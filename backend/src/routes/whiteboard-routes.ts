import express, { Router } from 'express';
import { requireAuth, AuthenticatedRequest } from '../auth/middleware';
import { whiteboardRepository } from '../db/repositories/whiteboard-repository';
import { meetingRepository } from '../db/repositories/meeting-repository';
import { isValidUuid, whiteboardService } from '../whiteboards/whiteboard-service';

export const whiteboardRouter = Router();

whiteboardRouter.use(express.json({ limit: '4mb' }));
whiteboardRouter.use(requireAuth);

function sanitizeBoardResponse(b: any, role?: string) {
  return {
    id: b.id,
    title: b.title,
    ownerId: b.owner_id,
    workspaceId: b.workspace_id,
    meetingId: b.meeting_id,
    roomId: b.room_id,
    accessMode: b.access_mode,
    defaultRole: b.default_role,
    shareToken: role === 'owner' ? b.share_token : undefined,
    templateId: b.template_id,
    objectCount: b.object_count,
    lastEditedBy: b.last_edited_by,
    createdAt: b.created_at instanceof Date ? b.created_at.toISOString() : b.created_at,
    updatedAt: b.updated_at instanceof Date ? b.updated_at.toISOString() : b.updated_at,
    deletedAt: b.deleted_at ? (b.deleted_at instanceof Date ? b.deleted_at.toISOString() : b.deleted_at) : null,
    role,
  };
}

function handleError(res: any, err: any, fallback: string) {
  const status = err?.statusCode || 500;
  res.status(status).json({
    error: err?.message || fallback,
    code: err?.code || 'WHITEBOARD_ERROR',
  });
}

// GET /api/whiteboards - List recent/accessible whiteboards
whiteboardRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const meetingId = typeof req.query.meetingId === 'string' ? req.query.meetingId : undefined;
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const includeDeleted = req.query.includeDeleted === 'true';

    const boards = await whiteboardRepository.listBoardsForUser({
      userId: user.id,
      meetingId,
      roomId,
      search,
      includeDeleted,
    });

    const withRoles = await Promise.all(
      boards.map(async (b) => {
        const role = await whiteboardService.resolveUserRole(b, user.id);
        return sanitizeBoardResponse(b, role || undefined);
      })
    );

    res.json({ whiteboards: withRoles });
  } catch (err: any) {
    handleError(res, err, 'Failed to list whiteboards');
  }
});

// GET /api/whiteboards/meeting/:roomId - List boards linked to a meeting room
whiteboardRouter.get('/meeting/:roomId', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const roomId = String(req.params.roomId || '').toLowerCase().trim();
    const meeting = await meetingRepository.findByRoomId(roomId);
    const boards = await whiteboardRepository.listBoardsByRoomId(roomId);
    const accessible = [];
    for (const b of boards) {
      const role = await whiteboardService.resolveUserRole(b, user.id);
      if (role) {
        accessible.push(sanitizeBoardResponse(b, role));
      }
    }
    res.json({
      roomId,
      meetingId: meeting?.id || null,
      whiteboards: accessible,
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to load meeting whiteboards');
  }
});

// POST /api/whiteboards - Create a new whiteboard
whiteboardRouter.post('/', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const {
      title,
      meetingId,
      roomId,
      accessMode,
      defaultRole,
      templateId,
      initialDocument,
    } = req.body || {};

    const result = await whiteboardService.createBoard({
      userId: user.id,
      title,
      meetingId,
      roomId,
      accessMode,
      defaultRole,
      templateId,
      initialDocument,
    });

    res.status(201).json({
      whiteboard: sanitizeBoardResponse(result.board, 'owner'),
      document: {
        version: result.document.document_version,
        serializedDocument: result.document.serialized_document,
        updatedAt: result.document.updated_at.toISOString(),
      },
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to create whiteboard');
  }
});

// GET /api/whiteboards/:id - Retrieve board, document, members, and comments
whiteboardRouter.get('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const shareToken = typeof req.query.token === 'string'
      ? req.query.token
      : (typeof req.headers['x-whiteboard-token'] === 'string' ? req.headers['x-whiteboard-token'] : undefined);

    const { board, role, document, members, comments } = await whiteboardService.getBoardWithAccess(
      boardId,
      user.id,
      shareToken
    );

    res.json({
      whiteboard: sanitizeBoardResponse(board, role),
      role,
      document: {
        version: document.document_version,
        serializedDocument: document.serialized_document,
        updatedAt: document.updated_at.toISOString(),
      },
      members: members.map((m) => ({
        id: m.id,
        userId: m.user_id,
        role: m.role,
        name: m.user_name || null,
        email: m.user_email || null,
        joinedAt: m.joined_at.toISOString(),
      })),
      comments: comments.map((c) => ({
        id: c.id,
        objectId: c.object_id,
        parentId: c.parent_id,
        authorId: c.author_id,
        authorName: c.author_name,
        body: c.body,
        x: c.x,
        y: c.y,
        resolved: c.resolved,
        reactions: c.reactions,
        createdAt: c.created_at.toISOString(),
        updatedAt: c.updated_at.toISOString(),
      })),
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to retrieve whiteboard');
  }
});

// PATCH /api/whiteboards/:id - Rename or update sharing settings
whiteboardRouter.patch('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const { title, accessMode, defaultRole, regenerateShareToken } = req.body || {};

    const updated = await whiteboardService.updateBoardMetadata(boardId, user.id, {
      title,
      accessMode,
      defaultRole,
      regenerateShareToken,
    });
    const role = await whiteboardService.resolveUserRole(updated, user.id);

    res.json({
      whiteboard: sanitizeBoardResponse(updated, role || undefined),
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to update whiteboard');
  }
});

// POST /api/whiteboards/:id/duplicate - Duplicate a whiteboard
whiteboardRouter.post('/:id/duplicate', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const { title } = req.body || {};

    const result = await whiteboardService.duplicateBoard(boardId, user.id, title);
    res.status(201).json({
      whiteboard: sanitizeBoardResponse(result.board, 'owner'),
      document: {
        version: result.document.document_version,
        serializedDocument: result.document.serialized_document,
        updatedAt: result.document.updated_at.toISOString(),
      },
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to duplicate whiteboard');
  }
});

// POST /api/whiteboards/:id/restore - Restore soft-deleted whiteboard
whiteboardRouter.post('/:id/restore', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const restored = await whiteboardService.restoreBoard(boardId, user.id);
    res.json({ whiteboard: sanitizeBoardResponse(restored, 'owner') });
  } catch (err: any) {
    handleError(res, err, 'Failed to restore whiteboard');
  }
});

// DELETE /api/whiteboards/:id - Soft-delete or permanently delete
whiteboardRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const permanent = req.query.permanent === 'true';
    const result = await whiteboardService.deleteBoard(boardId, user.id, permanent);
    res.json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to delete whiteboard');
  }
});

// POST /api/whiteboards/:id/ops - Apply CRDT operation batch
whiteboardRouter.post('/:id/ops', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const { operations, token } = req.body || {};
    const result = await whiteboardService.applyOperations(boardId, user.id, operations, token);
    res.json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to apply operations');
  }
});

// PUT /api/whiteboards/:id/document - Autosave checkpoint (CRDT-merged, never overwrites newer state)
whiteboardRouter.put('/:id/document', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const { serializedDocument, token } = req.body || {};
    const saved = await whiteboardService.saveDocumentSnapshot(boardId, user.id, serializedDocument, token);
    res.json({
      version: saved.document_version,
      serializedDocument: saved.serialized_document,
      updatedAt: saved.updated_at.toISOString(),
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to save whiteboard document');
  }
});

// GET /api/whiteboards/:id/history - Version / operation history
whiteboardRouter.get('/:id/history', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    await whiteboardService.getBoardWithAccess(boardId, user.id);
    const sinceVersion = req.query.sinceVersion !== undefined ? Number(req.query.sinceVersion) : undefined;
    const history = await whiteboardRepository.listHistory(boardId, 50, sinceVersion);
    res.json({
      history: history.map((h) => ({
        id: h.id,
        documentVersion: h.document_version,
        operation: h.operation,
        actorId: h.actor_id,
        createdAt: h.created_at.toISOString(),
      })),
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to load whiteboard history');
  }
});

// Collaborators management
whiteboardRouter.post('/:id/members', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const { email, role } = req.body || {};
    if (!email || !['owner', 'editor', 'commenter', 'viewer'].includes(role)) {
      res.status(400).json({ error: 'Valid email and role are required' });
      return;
    }
    const member = await whiteboardService.upsertCollaborator({
      boardId,
      actorId: user.id,
      email,
      role,
    });
    res.status(201).json({
      member: {
        id: member.id,
        userId: member.user_id,
        role: member.role,
        name: member.user_name || null,
        email: member.user_email || null,
        joinedAt: member.joined_at.toISOString(),
      },
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to add collaborator');
  }
});

whiteboardRouter.delete('/:id/members/:userId', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const targetUserId = String(req.params.userId || '');
    if (!isValidUuid(targetUserId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }
    await whiteboardService.removeCollaborator(boardId, user.id, targetUserId);
    res.json({ removed: true });
  } catch (err: any) {
    handleError(res, err, 'Failed to remove collaborator');
  }
});

// Comments & Reactions
whiteboardRouter.post('/:id/comments', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const { objectId, parentId, body, x, y, token } = req.body || {};
    const comment = await whiteboardService.addComment({
      boardId,
      userId: user.id,
      userName: user.name || user.email,
      objectId,
      parentId,
      body,
      x,
      y,
      shareToken: token,
    });
    res.status(201).json({
      comment: {
        id: comment.id,
        objectId: comment.object_id,
        parentId: comment.parent_id,
        authorId: comment.author_id,
        authorName: comment.author_name,
        body: comment.body,
        x: comment.x,
        y: comment.y,
        resolved: comment.resolved,
        reactions: comment.reactions,
        createdAt: comment.created_at.toISOString(),
        updatedAt: comment.updated_at.toISOString(),
      },
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to create comment');
  }
});

whiteboardRouter.patch('/:id/comments/:commentId', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const commentId = String(req.params.commentId || '');
    const { resolved, body } = req.body || {};
    const updated = await whiteboardService.updateComment({
      boardId,
      commentId,
      userId: user.id,
      resolved,
      body,
    });
    res.json({ comment: updated });
  } catch (err: any) {
    handleError(res, err, 'Failed to update comment');
  }
});

whiteboardRouter.delete('/:id/comments/:commentId', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const commentId = String(req.params.commentId || '');
    const result = await whiteboardService.deleteComment(boardId, commentId, user.id);
    res.json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to delete comment');
  }
});

whiteboardRouter.post('/:id/comments/:commentId/react', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const boardId = String(req.params.id || '');
    const commentId = String(req.params.commentId || '');
    const { emoji } = req.body || {};
    const updated = await whiteboardService.toggleCommentReaction(boardId, commentId, user.id, emoji);
    res.json({ comment: updated });
  } catch (err: any) {
    handleError(res, err, 'Failed to toggle reaction');
  }
});
