import { Server as SocketServer, Socket } from 'socket.io';
import { UserRecord } from '../db/types';
import { whiteboardRepository } from '../db/repositories/whiteboard-repository';
import { isValidUuid, whiteboardService } from './whiteboard-service';
import { sanitizeText } from './whiteboard-crdt';

interface CollaboratorPresence {
  socketId: string;
  userId: string;
  name: string;
  role: string;
  color: string;
  cursor?: { x: number; y: number } | null;
  selectedIds?: string[];
  activity?: string | null;
  lastSeenAt: number;
}

const CURSOR_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#059669',
  '#d97706',
  '#dc2626',
  '#0891b2',
  '#4f46e5',
];

function pickColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  }
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

const boardPresence = new Map<string, Map<string, CollaboratorPresence>>();

function getBoardRoomName(boardId: string): string {
  return `wb:${boardId}`;
}

function getPresenceList(boardId: string): CollaboratorPresence[] {
  const map = boardPresence.get(boardId);
  if (!map) return [];
  return Array.from(map.values());
}

export function registerWhiteboardSocketHandlers(io: SocketServer) {
  io.on('connection', (socket: Socket) => {
    const user: UserRecord | undefined = socket.data?.user;
    if (!user) return;

    const joinedBoards = new Set<string>();
    let opWindowStart = Date.now();
    let opCountInWindow = 0;

    const leaveBoard = (boardId: string) => {
      if (!joinedBoards.has(boardId)) return;
      joinedBoards.delete(boardId);
      socket.leave(getBoardRoomName(boardId));

      const map = boardPresence.get(boardId);
      if (map) {
        map.delete(socket.id);
        if (map.size === 0) {
          boardPresence.delete(boardId);
        }
      }
      io.to(getBoardRoomName(boardId)).emit('wb:presence', {
        boardId,
        collaborators: getPresenceList(boardId),
      });
    };

    socket.on('wb:join', async (payload: { boardId?: string; token?: string }, cb?: (res: any) => void) => {
      try {
        const boardId = String(payload?.boardId || '');
        if (!isValidUuid(boardId)) {
          cb?.({ ok: false, error: 'Invalid whiteboard ID' });
          return;
        }

        const { board, role, document, comments } = await whiteboardService.getBoardWithAccess(
          boardId,
          user.id,
          payload?.token
        );

        joinedBoards.add(boardId);
        socket.join(getBoardRoomName(boardId));

        if (!boardPresence.has(boardId)) {
          boardPresence.set(boardId, new Map());
        }
        const presence: CollaboratorPresence = {
          socketId: socket.id,
          userId: user.id,
          name: user.name || user.email,
          role,
          color: pickColor(user.id),
          cursor: null,
          selectedIds: [],
          activity: null,
          lastSeenAt: Date.now(),
        };
        boardPresence.get(boardId)!.set(socket.id, presence);

        io.to(getBoardRoomName(boardId)).emit('wb:presence', {
          boardId,
          collaborators: getPresenceList(boardId),
        });

        cb?.({
          ok: true,
          board: {
            id: board.id,
            title: board.title,
            accessMode: board.access_mode,
            defaultRole: board.default_role,
          },
          role,
          document: {
            version: document.document_version,
            serializedDocument: document.serialized_document,
          },
          comments,
          collaborators: getPresenceList(boardId),
        });
      } catch (err: any) {
        cb?.({ ok: false, error: err?.message || 'Failed to join whiteboard' });
      }
    });

    socket.on('wb:leave', (payload: { boardId?: string }) => {
      if (payload?.boardId) {
        leaveBoard(String(payload.boardId));
      }
    });

    socket.on(
      'wb:op',
      async (
        payload: { boardId?: string; operations?: any[]; token?: string },
        cb?: (res: any) => void
      ) => {
        try {
          const now = Date.now();
          if (now - opWindowStart > 1000) {
            opWindowStart = now;
            opCountInWindow = 0;
          }
          opCountInWindow += 1;
          if (opCountInWindow > 60) {
            cb?.({ ok: false, error: 'Rate limit exceeded' });
            return;
          }

          const boardId = String(payload?.boardId || '');
          const result = await whiteboardService.applyOperations(
            boardId,
            user.id,
            payload?.operations || [],
            payload?.token
          );

          if (result.acceptedOps.length > 0) {
            socket.to(getBoardRoomName(boardId)).emit('wb:op', {
              boardId,
              actorId: user.id,
              actorName: user.name || user.email,
              documentVersion: result.documentVersion,
              operations: result.acceptedOps,
            });
          }

          cb?.({
            ok: true,
            documentVersion: result.documentVersion,
            acceptedCount: result.acceptedOps.length,
          });
        } catch (err: any) {
          cb?.({ ok: false, error: err?.message || 'Operation rejected', code: err?.code });
        }
      }
    );

    socket.on(
      'wb:cursor',
      (payload: {
        boardId?: string;
        cursor?: { x: number; y: number } | null;
        selectedIds?: string[];
        activity?: string | null;
      }) => {
        const boardId = String(payload?.boardId || '');
        if (!joinedBoards.has(boardId)) return;

        const map = boardPresence.get(boardId);
        const existing = map?.get(socket.id);
        if (!existing) return;

        const cursor = payload?.cursor && Number.isFinite(payload.cursor.x) && Number.isFinite(payload.cursor.y)
          ? { x: payload.cursor.x, y: payload.cursor.y }
          : null;
        const selectedIds = Array.isArray(payload?.selectedIds)
          ? payload.selectedIds.slice(0, 50).map((id) => sanitizeText(id, 128))
          : existing.selectedIds;
        const activity = payload?.activity !== undefined
          ? (payload.activity ? sanitizeText(payload.activity, 64) : null)
          : existing.activity;

        existing.cursor = cursor;
        existing.selectedIds = selectedIds;
        existing.activity = activity;
        existing.lastSeenAt = Date.now();

        socket.to(getBoardRoomName(boardId)).emit('wb:cursor', {
          boardId,
          socketId: socket.id,
          userId: user.id,
          name: existing.name,
          color: existing.color,
          cursor,
          selectedIds,
          activity,
        });
      }
    );

    socket.on(
      'wb:comment',
      async (
        payload: {
          boardId?: string;
          action?: 'add' | 'resolve' | 'delete' | 'react';
          objectId?: string | null;
          parentId?: string | null;
          body?: string;
          x?: number;
          y?: number;
          commentId?: string;
          resolved?: boolean;
          emoji?: string;
          token?: string;
        },
        cb?: (res: any) => void
      ) => {
        try {
          const boardId = String(payload?.boardId || '');
          if (!isValidUuid(boardId)) {
            cb?.({ ok: false, error: 'Invalid board ID' });
            return;
          }

          let eventPayload: any = { boardId, action: payload?.action };

          if (payload?.action === 'add') {
            const comment = await whiteboardService.addComment({
              boardId,
              userId: user.id,
              userName: user.name || user.email,
              objectId: payload.objectId,
              parentId: payload.parentId,
              body: payload.body || '',
              x: payload.x,
              y: payload.y,
              shareToken: payload.token,
            });
            eventPayload.comment = comment;
          } else if (payload?.action === 'resolve' && payload.commentId) {
            const comment = await whiteboardService.updateComment({
              boardId,
              commentId: payload.commentId,
              userId: user.id,
              resolved: payload.resolved,
            });
            eventPayload.comment = comment;
          } else if (payload?.action === 'delete' && payload.commentId) {
            await whiteboardService.deleteComment(boardId, payload.commentId, user.id);
            eventPayload.commentId = payload.commentId;
          } else if (payload?.action === 'react' && payload.commentId && payload.emoji) {
            const comment = await whiteboardService.toggleCommentReaction(
              boardId,
              payload.commentId,
              user.id,
              payload.emoji
            );
            eventPayload.comment = comment;
          } else {
            cb?.({ ok: false, error: 'Unsupported comment action' });
            return;
          }

          io.to(getBoardRoomName(boardId)).emit('wb:comment', eventPayload);
          cb?.({ ok: true, ...eventPayload });
        } catch (err: any) {
          cb?.({ ok: false, error: err?.message || 'Comment failed' });
        }
      }
    );

    socket.on('wb:sync', async (payload: { boardId?: string; sinceVersion?: number }, cb?: (res: any) => void) => {
      try {
        const boardId = String(payload?.boardId || '');
        const { document, role, comments } = await whiteboardService.getBoardWithAccess(boardId, user.id);
        const sinceVersion = Number.isFinite(Number(payload?.sinceVersion)) ? Number(payload?.sinceVersion) : 0;
        const history = sinceVersion > 0 ? await whiteboardRepository.listHistory(boardId, 100, sinceVersion) : [];
        cb?.({
          ok: true,
          role,
          documentVersion: document.document_version,
          serializedDocument: document.serialized_document,
          comments,
          missedHistory: history,
        });
      } catch (err: any) {
        cb?.({ ok: false, error: err?.message || 'Sync failed' });
      }
    });

    socket.on('disconnect', () => {
      for (const boardId of Array.from(joinedBoards)) {
        leaveBoard(boardId);
      }
    });
  });
}
