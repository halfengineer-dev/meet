import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  whiteboardRepository,
  WhiteboardAccessMode,
  WhiteboardCommentRecord,
  WhiteboardMembershipRecord,
  WhiteboardRecord,
  WhiteboardRole,
} from '../db/repositories/whiteboard-repository';
import { meetingRepository } from '../db/repositories/meeting-repository';
import { alternativeHostRepository } from '../db/repositories/alternative-host-repository';
import { invitationRepository } from '../db/repositories/invitation-repository';
import { userRepository } from '../db/repositories/user-repository';
import {
  applyWhiteboardOperation,
  countActiveObjects,
  createEmptyDocument,
  MAX_DOC_PAYLOAD_BYTES,
  mergeDocuments,
  sanitizeText,
  SerializedWhiteboardDocument,
  validateAndSanitizeObject,
  validateOperation,
  WhiteboardOperation,
} from './whiteboard-crdt';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(id: string): boolean {
  return typeof id === 'string' && UUID_REGEX.test(id);
}

function makeError(message: string, statusCode: number, code: string) {
  const err = new Error(message);
  (err as any).statusCode = statusCode;
  (err as any).code = code;
  return err;
}

export class WhiteboardService {
  /**
   * Resolves a user's backend-authoritative effective role on a whiteboard.
   * Never trusts role claims sent by the browser.
   */
  public async resolveUserRole(
    board: WhiteboardRecord,
    userId: string,
    shareToken?: string | null
  ): Promise<WhiteboardRole | null> {
    if (board.deleted_at) {
      return board.owner_id === userId ? 'owner' : null;
    }

    if (board.owner_id === userId) {
      return 'owner';
    }

    const membership = await whiteboardRepository.getMembership(board.id, userId);
    if (membership) {
      return membership.role;
    }

    // Meeting-linked board: verify meeting access via Faceonn meeting repository
    if (board.access_mode === 'meeting' && (board.meeting_id || board.room_id)) {
      const meeting = board.meeting_id
        ? await meetingRepository.findById(board.meeting_id)
        : (board.room_id ? await meetingRepository.findByRoomId(board.room_id) : null);

      if (meeting && meeting.series_status !== 'cancelled') {
        const user = await userRepository.findById(userId);
        const isMeetingOwner = meeting.owner_user_id === userId;
        const isAltHost = await alternativeHostRepository.isAlternativeHost(meeting.id, userId);
        if (isMeetingOwner || isAltHost) {
          return 'editor';
        }

        const participant = await meetingRepository.getParticipant(meeting.id, userId);
        if (participant) {
          return board.default_role;
        }

        if (user) {
          const invites = await invitationRepository.listByMeeting(meeting.id);
          const invite = invites.find((i) => i.email.toLowerCase() === user.email.toLowerCase());
          if (invite && invite.status !== 'cancelled' && invite.status !== 'declined') {
            return board.default_role;
          }
        }

        // If meeting does not require explicit registration/invite (standard open room link),
        // any authenticated user who knows the active meeting roomId can collaborate under default_role
        if (!meeting.settings.requireAuthentication || !meeting.registration_required) {
          if (meeting.status === 'active') {
            return board.default_role;
          }
        }
      }
    }

    // Link-shared board: require matching authorized share token (or direct link mode)
    if (board.access_mode === 'link') {
      if (board.share_token && shareToken && board.share_token === shareToken) {
        return board.default_role;
      }
      // If user has no explicit share token, still allow if shareToken omitted ONLY when board explicitly permits link open without token?
      // Security requirement: "Anyone with an authorized link, if enabled by platform policy" -> require valid token or explicit membership
      if (shareToken && shareToken === board.share_token) {
        return board.default_role;
      }
    }

    return null;
  }

  public canEdit(role: WhiteboardRole | null): boolean {
    return role === 'owner' || role === 'editor';
  }

  public canComment(role: WhiteboardRole | null): boolean {
    return role === 'owner' || role === 'editor' || role === 'commenter';
  }

  public async createBoard(params: {
    userId: string;
    title?: string;
    meetingId?: string | null;
    roomId?: string | null;
    accessMode?: WhiteboardAccessMode;
    defaultRole?: 'editor' | 'commenter' | 'viewer';
    templateId?: string | null;
    initialDocument?: SerializedWhiteboardDocument;
  }) {
    let resolvedMeetingId: string | null = params.meetingId || null;
    let resolvedRoomId: string | null = params.roomId ? params.roomId.toLowerCase().trim() : null;

    if (resolvedRoomId && !resolvedMeetingId) {
      const m = await meetingRepository.findByRoomId(resolvedRoomId);
      if (m) resolvedMeetingId = m.id;
    } else if (resolvedMeetingId && !resolvedRoomId) {
      const m = await meetingRepository.findById(resolvedMeetingId);
      if (m) resolvedRoomId = m.room_id;
    }

    let doc = createEmptyDocument();
    if (params.initialDocument && params.initialDocument.objects) {
      const rawBytes = Buffer.byteLength(JSON.stringify(params.initialDocument), 'utf8');
      if (rawBytes > MAX_DOC_PAYLOAD_BYTES) {
        throw makeError('Initial document payload too large', 413, 'PAYLOAD_TOO_LARGE');
      }
      doc = mergeDocuments(doc, params.initialDocument, params.userId);
    }

    const title = sanitizeText(params.title || 'Untitled Whiteboard', 255) || 'Untitled Whiteboard';
    return whiteboardRepository.createBoard({
      title,
      ownerId: params.userId,
      meetingId: resolvedMeetingId,
      roomId: resolvedRoomId,
      accessMode: params.accessMode || (resolvedMeetingId || resolvedRoomId ? 'meeting' : 'private'),
      defaultRole: params.defaultRole || (resolvedMeetingId || resolvedRoomId ? 'editor' : 'viewer'),
      templateId: params.templateId ? sanitizeText(params.templateId, 64) : null,
      initialDocument: doc,
    });
  }

  public async getBoardWithAccess(boardId: string, userId: string, shareToken?: string | null) {
    if (!isValidUuid(boardId)) {
      throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    }
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) {
      throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');
    }

    const role = await this.resolveUserRole(board, userId, shareToken);
    if (!role) {
      throw makeError('You do not have access to this whiteboard', 403, 'FORBIDDEN');
    }

    // Auto-record membership when joining via meeting or authorized link so it appears in Recent Whiteboards
    if (role !== 'owner') {
      const existingMembership = await whiteboardRepository.getMembership(board.id, userId);
      if (!existingMembership) {
        const user = await userRepository.findById(userId);
        await whiteboardRepository.upsertMembership({
          boardId: board.id,
          userId,
          role,
          invitedBy: board.owner_id,
          userName: user?.name || null,
          userEmail: user?.email,
        });
      }
    }

    const document = (await whiteboardRepository.getDocument(board.id)) || {
      id: uuidv4(),
      whiteboard_id: board.id,
      document_version: 1,
      serialized_document: createEmptyDocument(),
      updated_at: board.updated_at,
    };
    const members = await whiteboardRepository.listMemberships(board.id);
    const comments = await whiteboardRepository.listComments(board.id);

    return { board, role, document, members, comments };
  }

  public async updateBoardMetadata(
    boardId: string,
    userId: string,
    updates: {
      title?: string;
      accessMode?: WhiteboardAccessMode;
      defaultRole?: 'editor' | 'commenter' | 'viewer';
      regenerateShareToken?: boolean;
    }
  ) {
    if (!isValidUuid(boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    const role = await this.resolveUserRole(board, userId);
    if (!this.canEdit(role)) {
      throw makeError('Only board owners or editors can update board settings', 403, 'FORBIDDEN');
    }

    const patch: any = {};
    if (updates.title !== undefined) {
      const cleanTitle = sanitizeText(updates.title, 255).trim();
      if (!cleanTitle) throw makeError('Board title cannot be empty', 400, 'INVALID_TITLE');
      patch.title = cleanTitle;
    }

    // Sharing settings restricted strictly to board owner
    if (
      updates.accessMode !== undefined ||
      updates.defaultRole !== undefined ||
      updates.regenerateShareToken
    ) {
      if (role !== 'owner') {
        throw makeError('Only the board owner can change sharing settings', 403, 'FORBIDDEN');
      }
      if (updates.accessMode !== undefined) {
        if (!['private', 'invited', 'meeting', 'link'].includes(updates.accessMode)) {
          throw makeError('Invalid access mode', 400, 'INVALID_ACCESS_MODE');
        }
        patch.access_mode = updates.accessMode;
      }
      if (updates.defaultRole !== undefined) {
        if (!['editor', 'commenter', 'viewer'].includes(updates.defaultRole)) {
          throw makeError('Invalid default role', 400, 'INVALID_ROLE');
        }
        patch.default_role = updates.defaultRole;
      }
      if (updates.regenerateShareToken) {
        patch.share_token = crypto.randomBytes(18).toString('hex');
      }
    }

    const updated = await whiteboardRepository.updateBoard(boardId, patch);
    return updated!;
  }

  public async duplicateBoard(boardId: string, userId: string, titleOverride?: string) {
    const { board, document, role } = await this.getBoardWithAccess(boardId, userId);
    if (!role) throw makeError('Forbidden', 403, 'FORBIDDEN');

    const newTitle = sanitizeText(titleOverride || `${board.title} (Copy)`, 255);
    return whiteboardRepository.createBoard({
      title: newTitle,
      ownerId: userId,
      workspaceId: board.workspace_id,
      accessMode: 'private',
      defaultRole: 'viewer',
      templateId: board.template_id,
      initialDocument: JSON.parse(JSON.stringify(document.serialized_document)),
      objectCount: board.object_count,
    });
  }

  public async deleteBoard(boardId: string, userId: string, permanent = false) {
    if (!isValidUuid(boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(boardId, true);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    if (board.owner_id !== userId) {
      throw makeError('Only the board owner can delete this whiteboard', 403, 'FORBIDDEN');
    }

    if (permanent) {
      await whiteboardRepository.hardDeleteBoard(boardId);
      return { deleted: true, permanent: true };
    }

    await whiteboardRepository.updateBoard(boardId, { deleted_at: new Date() });
    return { deleted: true, permanent: false };
  }

  public async restoreBoard(boardId: string, userId: string) {
    if (!isValidUuid(boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(boardId, true);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');
    if (board.owner_id !== userId) {
      throw makeError('Only the board owner can restore this whiteboard', 403, 'FORBIDDEN');
    }
    const restored = await whiteboardRepository.updateBoard(boardId, { deleted_at: null });
    return restored!;
  }

  public async applyOperations(
    boardId: string,
    userId: string,
    rawOps: any[],
    shareToken?: string | null
  ) {
    if (!isValidUuid(boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) throw makeError('Whiteboard not found or deleted', 404, 'BOARD_NOT_FOUND');

    const role = await this.resolveUserRole(board, userId, shareToken);
    if (!this.canEdit(role)) {
      throw makeError('You do not have edit permission on this whiteboard', 403, 'FORBIDDEN');
    }

    if (!Array.isArray(rawOps) || rawOps.length === 0 || rawOps.length > 200) {
      throw makeError('Operations batch must contain between 1 and 200 operations', 400, 'INVALID_OPERATIONS');
    }

    const docRecord = await whiteboardRepository.getDocument(boardId);
    let currentDoc = docRecord?.serialized_document || createEmptyDocument();
    const acceptedOps: WhiteboardOperation[] = [];

    for (const rawOp of rawOps) {
      const validOp = validateOperation(rawOp, userId);
      if (!validOp) {
        throw makeError('Malformed or oversized whiteboard operation rejected', 400, 'MALFORMED_OPERATION');
      }
      const result = applyWhiteboardOperation(currentDoc, validOp);
      currentDoc = result.document;
      if (result.applied) {
        acceptedOps.push(validOp);
      }
    }

    if (acceptedOps.length === 0) {
      return {
        documentVersion: docRecord?.document_version || 1,
        acceptedOps: [],
        document: currentDoc,
      };
    }

    const saved = await whiteboardRepository.saveDocumentAndAppendHistory({
      boardId,
      document: currentDoc,
      actorId: userId,
      operation: { ops: acceptedOps },
      objectCount: countActiveObjects(currentDoc),
    });

    return {
      documentVersion: saved.document_version,
      acceptedOps,
      document: saved.serialized_document,
    };
  }

  public async saveDocumentSnapshot(
    boardId: string,
    userId: string,
    incomingDoc: SerializedWhiteboardDocument,
    shareToken?: string | null
  ) {
    if (!isValidUuid(boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) throw makeError('Whiteboard not found or deleted', 404, 'BOARD_NOT_FOUND');

    const role = await this.resolveUserRole(board, userId, shareToken);
    if (!this.canEdit(role)) {
      throw makeError('You do not have edit permission on this whiteboard', 403, 'FORBIDDEN');
    }

    if (!incomingDoc || typeof incomingDoc !== 'object' || !incomingDoc.objects) {
      throw makeError('Malformed whiteboard document payload', 400, 'MALFORMED_DOCUMENT');
    }

    const rawBytes = Buffer.byteLength(JSON.stringify(incomingDoc), 'utf8');
    if (rawBytes > MAX_DOC_PAYLOAD_BYTES) {
      throw makeError('Document payload exceeds maximum limit', 413, 'PAYLOAD_TOO_LARGE');
    }

    // Validate every object before merge
    for (const [id, rawObj] of Object.entries(incomingDoc.objects)) {
      if (!validateAndSanitizeObject(rawObj, userId)) {
        throw makeError(`Malformed canvas object: ${id}`, 400, 'MALFORMED_OBJECT');
      }
    }

    const existing = await whiteboardRepository.getDocument(boardId);
    const baseDoc = existing?.serialized_document || createEmptyDocument();
    const mergedDoc = mergeDocuments(baseDoc, incomingDoc, userId);

    const saved = await whiteboardRepository.saveDocumentAndAppendHistory({
      boardId,
      document: mergedDoc,
      actorId: userId,
      operation: { type: 'checkpoint', objectCount: countActiveObjects(mergedDoc) },
      objectCount: countActiveObjects(mergedDoc),
    });

    return saved;
  }

  public async upsertCollaborator(params: {
    boardId: string;
    actorId: string;
    email: string;
    role: WhiteboardRole;
  }): Promise<WhiteboardMembershipRecord> {
    if (!isValidUuid(params.boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(params.boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    if (board.owner_id !== params.actorId) {
      throw makeError('Only the board owner can manage collaborators', 403, 'FORBIDDEN');
    }

    const targetUser = await userRepository.findByEmail(params.email);
    if (!targetUser || targetUser.status !== 'active') {
      throw makeError('Collaborator account not found', 404, 'USER_NOT_FOUND');
    }

    if (params.role === 'owner') {
      // Transfer ownership
      await whiteboardRepository.updateBoard(board.id, { owner_id: targetUser.id });
      await whiteboardRepository.upsertMembership({
        boardId: board.id,
        userId: params.actorId,
        role: 'editor',
        invitedBy: params.actorId,
      });
    }

    const membership = await whiteboardRepository.upsertMembership({
      boardId: board.id,
      userId: targetUser.id,
      role: params.role,
      invitedBy: params.actorId,
      userName: targetUser.name,
      userEmail: targetUser.email,
    });

    if (board.access_mode === 'private') {
      await whiteboardRepository.updateBoard(board.id, { access_mode: 'invited' });
    }

    return membership;
  }

  public async removeCollaborator(boardId: string, actorId: string, targetUserId: string) {
    if (!isValidUuid(boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');
    if (board.owner_id !== actorId) {
      throw makeError('Only the board owner can remove collaborators', 403, 'FORBIDDEN');
    }
    if (targetUserId === board.owner_id) {
      throw makeError('Cannot remove the board owner', 400, 'CANNOT_REMOVE_OWNER');
    }
    return whiteboardRepository.removeMembership(boardId, targetUserId);
  }

  public async addComment(params: {
    boardId: string;
    userId: string;
    userName: string;
    objectId?: string | null;
    parentId?: string | null;
    body: string;
    x?: number;
    y?: number;
    shareToken?: string | null;
  }): Promise<WhiteboardCommentRecord> {
    if (!isValidUuid(params.boardId)) throw makeError('Invalid whiteboard ID', 400, 'INVALID_BOARD_ID');
    const board = await whiteboardRepository.findBoardById(params.boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    const role = await this.resolveUserRole(board, params.userId, params.shareToken);
    if (!this.canComment(role)) {
      throw makeError('Comment permission required', 403, 'FORBIDDEN');
    }

    const cleanBody = sanitizeText(params.body, 4000).trim();
    if (!cleanBody) {
      throw makeError('Comment cannot be empty', 400, 'INVALID_COMMENT');
    }

    return whiteboardRepository.createComment({
      boardId: params.boardId,
      objectId: params.objectId ? sanitizeText(params.objectId, 128) : null,
      parentId: params.parentId && isValidUuid(params.parentId) ? params.parentId : null,
      authorId: params.userId,
      authorName: sanitizeText(params.userName || 'Faceonn User', 120),
      body: cleanBody,
      x: Number.isFinite(Number(params.x)) ? Number(params.x) : 0,
      y: Number.isFinite(Number(params.y)) ? Number(params.y) : 0,
    });
  }

  public async updateComment(params: {
    boardId: string;
    commentId: string;
    userId: string;
    resolved?: boolean;
    body?: string;
  }) {
    if (!isValidUuid(params.boardId) || !isValidUuid(params.commentId)) {
      throw makeError('Invalid ID', 400, 'INVALID_ID');
    }
    const board = await whiteboardRepository.findBoardById(params.boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    const role = await this.resolveUserRole(board, params.userId);
    if (!this.canComment(role)) throw makeError('Forbidden', 403, 'FORBIDDEN');

    const comment = await whiteboardRepository.findCommentById(params.commentId);
    if (!comment || comment.whiteboard_id !== params.boardId) {
      throw makeError('Comment not found', 404, 'COMMENT_NOT_FOUND');
    }

    const patch: any = {};
    if (params.body !== undefined) {
      if (comment.author_id !== params.userId) {
        throw makeError('You can only edit your own comments', 403, 'FORBIDDEN');
      }
      const cleanBody = sanitizeText(params.body, 4000).trim();
      if (!cleanBody) throw makeError('Comment cannot be empty', 400, 'INVALID_COMMENT');
      patch.body = cleanBody;
    }

    if (params.resolved !== undefined) {
      patch.resolved = Boolean(params.resolved);
      patch.resolved_by = params.resolved ? params.userId : null;
    }

    return whiteboardRepository.updateComment(params.commentId, patch);
  }

  public async deleteComment(boardId: string, commentId: string, userId: string) {
    if (!isValidUuid(boardId) || !isValidUuid(commentId)) {
      throw makeError('Invalid ID', 400, 'INVALID_ID');
    }
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    const comment = await whiteboardRepository.findCommentById(commentId);
    if (!comment || comment.whiteboard_id !== boardId) {
      throw makeError('Comment not found', 404, 'COMMENT_NOT_FOUND');
    }

    const role = await this.resolveUserRole(board, userId);
    if (comment.author_id !== userId && role !== 'owner') {
      throw makeError('You can only delete your own comments', 403, 'FORBIDDEN');
    }

    await whiteboardRepository.updateComment(commentId, { deleted_at: new Date() });
    return { deleted: true };
  }

  public async toggleCommentReaction(boardId: string, commentId: string, userId: string, emoji: string) {
    if (!isValidUuid(boardId) || !isValidUuid(commentId)) {
      throw makeError('Invalid ID', 400, 'INVALID_ID');
    }
    const board = await whiteboardRepository.findBoardById(boardId, false);
    if (!board) throw makeError('Whiteboard not found', 404, 'BOARD_NOT_FOUND');

    const role = await this.resolveUserRole(board, userId);
    if (!this.canComment(role)) throw makeError('Forbidden', 403, 'FORBIDDEN');

    const comment = await whiteboardRepository.findCommentById(commentId);
    if (!comment || comment.whiteboard_id !== boardId) {
      throw makeError('Comment not found', 404, 'COMMENT_NOT_FOUND');
    }

    const cleanEmoji = sanitizeText(emoji, 16).trim();
    if (!cleanEmoji) throw makeError('Invalid emoji', 400, 'INVALID_EMOJI');

    const reactions = { ...(comment.reactions || {}) };
    const users = new Set<string>(Array.isArray(reactions[cleanEmoji]) ? reactions[cleanEmoji] : []);
    if (users.has(userId)) {
      users.delete(userId);
    } else {
      users.add(userId);
    }
    if (users.size === 0) {
      delete reactions[cleanEmoji];
    } else {
      reactions[cleanEmoji] = Array.from(users);
    }

    return whiteboardRepository.updateComment(commentId, { reactions });
  }
}

export const whiteboardService = new WhiteboardService();
