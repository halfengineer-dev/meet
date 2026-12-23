import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getDatabasePool, isUsingPostgres } from '../database';
import {
  createEmptyDocument,
  SerializedWhiteboardDocument,
} from '../../whiteboards/whiteboard-crdt';

export type WhiteboardAccessMode = 'private' | 'invited' | 'meeting' | 'link';
export type WhiteboardRole = 'owner' | 'editor' | 'commenter' | 'viewer';

export interface WhiteboardRecord {
  id: string;
  title: string;
  owner_id: string;
  workspace_id: string | null;
  meeting_id: string | null;
  room_id: string | null;
  access_mode: WhiteboardAccessMode;
  default_role: 'editor' | 'commenter' | 'viewer';
  share_token: string | null;
  template_id: string | null;
  object_count: number;
  last_edited_by: string | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface WhiteboardMembershipRecord {
  id: string;
  whiteboard_id: string;
  user_id: string;
  role: WhiteboardRole;
  permissions: Record<string, boolean>;
  invited_by: string | null;
  joined_at: Date;
  user_name?: string | null;
  user_email?: string;
}

export interface WhiteboardDocumentRecord {
  id: string;
  whiteboard_id: string;
  document_version: number;
  serialized_document: SerializedWhiteboardDocument;
  updated_at: Date;
}

export interface WhiteboardHistoryRecord {
  id: string;
  whiteboard_id: string;
  document_version: number;
  operation: Record<string, any>;
  actor_id: string | null;
  created_at: Date;
}

export interface WhiteboardCommentRecord {
  id: string;
  whiteboard_id: string;
  object_id: string | null;
  parent_id: string | null;
  author_id: string;
  author_name: string;
  body: string;
  x: number;
  y: number;
  resolved: boolean;
  resolved_by: string | null;
  reactions: Record<string, string[]>;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

class WhiteboardRepository {
  private inMemoryBoards = new Map<string, WhiteboardRecord>();
  private inMemoryMemberships = new Map<string, WhiteboardMembershipRecord>();
  private inMemoryDocuments = new Map<string, WhiteboardDocumentRecord>();
  private inMemoryHistory = new Map<string, WhiteboardHistoryRecord[]>();
  private inMemoryComments = new Map<string, WhiteboardCommentRecord>();

  private normalizeBoard(row: any): WhiteboardRecord {
    return {
      id: row.id,
      title: row.title,
      owner_id: row.owner_id,
      workspace_id: row.workspace_id || null,
      meeting_id: row.meeting_id || null,
      room_id: row.room_id || null,
      access_mode: (row.access_mode || 'private') as WhiteboardAccessMode,
      default_role: (row.default_role || 'viewer') as 'editor' | 'commenter' | 'viewer',
      share_token: row.share_token || null,
      template_id: row.template_id || null,
      object_count: Number(row.object_count || 0),
      last_edited_by: row.last_edited_by || null,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
      deleted_at: row.deleted_at ? new Date(row.deleted_at) : null,
    };
  }

  private normalizeMembership(row: any): WhiteboardMembershipRecord {
    return {
      id: row.id,
      whiteboard_id: row.whiteboard_id,
      user_id: row.user_id,
      role: row.role as WhiteboardRole,
      permissions: typeof row.permissions === 'string' ? JSON.parse(row.permissions) : (row.permissions || {}),
      invited_by: row.invited_by || null,
      joined_at: new Date(row.joined_at),
      user_name: row.user_name ?? undefined,
      user_email: row.user_email ?? undefined,
    };
  }

  private normalizeDocument(row: any): WhiteboardDocumentRecord {
    const doc = typeof row.serialized_document === 'string'
      ? JSON.parse(row.serialized_document)
      : row.serialized_document;
    return {
      id: row.id,
      whiteboard_id: row.whiteboard_id,
      document_version: Number(row.document_version || 1),
      serialized_document: doc && doc.objects ? doc : createEmptyDocument(),
      updated_at: new Date(row.updated_at),
    };
  }

  private normalizeComment(row: any): WhiteboardCommentRecord {
    const reactions = typeof row.reactions === 'string'
      ? JSON.parse(row.reactions)
      : (row.reactions || {});
    return {
      id: row.id,
      whiteboard_id: row.whiteboard_id,
      object_id: row.object_id || null,
      parent_id: row.parent_id || null,
      author_id: row.author_id,
      author_name: row.author_name || 'User',
      body: row.body,
      x: Number(row.x || 0),
      y: Number(row.y || 0),
      resolved: Boolean(row.resolved),
      resolved_by: row.resolved_by || null,
      reactions,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
      deleted_at: row.deleted_at ? new Date(row.deleted_at) : null,
    };
  }

  public async createBoard(params: {
    id?: string;
    title: string;
    ownerId: string;
    workspaceId?: string | null;
    meetingId?: string | null;
    roomId?: string | null;
    accessMode?: WhiteboardAccessMode;
    defaultRole?: 'editor' | 'commenter' | 'viewer';
    templateId?: string | null;
    initialDocument?: SerializedWhiteboardDocument;
    objectCount?: number;
  }): Promise<{ board: WhiteboardRecord; document: WhiteboardDocumentRecord }> {
    const id = params.id || uuidv4();
    const docId = uuidv4();
    const membershipId = uuidv4();
    const now = new Date();
    const shareToken = crypto.randomBytes(18).toString('hex');
    const docData = params.initialDocument || createEmptyDocument();
    const objectCount = params.objectCount ?? Object.values(docData.objects || {}).filter((o) => !o.deletedAt).length;

    const board: WhiteboardRecord = {
      id,
      title: params.title.trim() || 'Untitled Whiteboard',
      owner_id: params.ownerId,
      workspace_id: params.workspaceId || null,
      meeting_id: params.meetingId || null,
      room_id: params.roomId ? params.roomId.toLowerCase().trim() : null,
      access_mode: params.accessMode || (params.meetingId || params.roomId ? 'meeting' : 'private'),
      default_role: params.defaultRole || 'viewer',
      share_token: shareToken,
      template_id: params.templateId || null,
      object_count: objectCount,
      last_edited_by: params.ownerId,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    const document: WhiteboardDocumentRecord = {
      id: docId,
      whiteboard_id: id,
      document_version: 1,
      serialized_document: docData,
      updated_at: now,
    };

    const ownerMembership: WhiteboardMembershipRecord = {
      id: membershipId,
      whiteboard_id: id,
      user_id: params.ownerId,
      role: 'owner',
      permissions: { canEdit: true, canComment: true, canShare: true, canDelete: true },
      invited_by: params.ownerId,
      joined_at: now,
    };

    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO whiteboards
           (id, title, owner_id, workspace_id, meeting_id, room_id, access_mode, default_role, share_token, template_id, object_count, last_edited_by, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            board.id,
            board.title,
            board.owner_id,
            board.workspace_id,
            board.meeting_id,
            board.room_id,
            board.access_mode,
            board.default_role,
            board.share_token,
            board.template_id,
            board.object_count,
            board.last_edited_by,
            board.created_at,
            board.updated_at,
          ]
        );
        await client.query(
          `INSERT INTO whiteboard_memberships
           (id, whiteboard_id, user_id, role, permissions, invited_by, joined_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            ownerMembership.id,
            ownerMembership.whiteboard_id,
            ownerMembership.user_id,
            ownerMembership.role,
            JSON.stringify(ownerMembership.permissions),
            ownerMembership.invited_by,
            ownerMembership.joined_at,
          ]
        );
        await client.query(
          `INSERT INTO whiteboard_documents
           (id, whiteboard_id, document_version, serialized_document, updated_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            document.id,
            document.whiteboard_id,
            document.document_version,
            JSON.stringify(document.serialized_document),
            document.updated_at,
          ]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } else {
      this.inMemoryBoards.set(board.id, board);
      this.inMemoryMemberships.set(`${board.id}:${board.owner_id}`, ownerMembership);
      this.inMemoryDocuments.set(board.id, document);
      this.inMemoryHistory.set(board.id, []);
    }

    return { board, document };
  }

  public async findBoardById(boardId: string, includeDeleted = false): Promise<WhiteboardRecord | null> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const sql = includeDeleted
        ? 'SELECT * FROM whiteboards WHERE id = $1 LIMIT 1'
        : 'SELECT * FROM whiteboards WHERE id = $1 AND deleted_at IS NULL LIMIT 1';
      const res = await pool.query(sql, [boardId]);
      return res.rows[0] ? this.normalizeBoard(res.rows[0]) : null;
    }

    const board = this.inMemoryBoards.get(boardId);
    if (!board) return null;
    if (!includeDeleted && board.deleted_at) return null;
    return { ...board };
  }

  public async listBoardsForUser(params: {
    userId: string;
    meetingId?: string;
    roomId?: string;
    search?: string;
    includeDeleted?: boolean;
  }): Promise<WhiteboardRecord[]> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const conditions: string[] = [];
      const values: any[] = [params.userId];
      let idx = 2;

      if (!params.includeDeleted) {
        conditions.push('w.deleted_at IS NULL');
      }
      if (params.meetingId) {
        conditions.push(`w.meeting_id = $${idx++}`);
        values.push(params.meetingId);
      }
      if (params.roomId) {
        conditions.push(`w.room_id = $${idx++}`);
        values.push(params.roomId.toLowerCase().trim());
      }
      if (params.search?.trim()) {
        conditions.push(`LOWER(w.title) LIKE $${idx++}`);
        values.push(`%${params.search.trim().toLowerCase()}%`);
      }

      const extraWhere = conditions.length ? `AND ${conditions.join(' AND ')}` : '';
      const res = await pool.query(
        `SELECT DISTINCT w.* FROM whiteboards w
         LEFT JOIN whiteboard_memberships m ON m.whiteboard_id = w.id AND m.user_id = $1
         WHERE (w.owner_id = $1 OR m.user_id IS NOT NULL)
         ${extraWhere}
         ORDER BY w.updated_at DESC
         LIMIT 100`,
        values
      );
      return res.rows.map((r) => this.normalizeBoard(r));
    }

    const memberBoardIds = new Set<string>();
    for (const m of this.inMemoryMemberships.values()) {
      if (m.user_id === params.userId) memberBoardIds.add(m.whiteboard_id);
    }

    const results: WhiteboardRecord[] = [];
    for (const b of this.inMemoryBoards.values()) {
      if (!params.includeDeleted && b.deleted_at) continue;
      if (b.owner_id !== params.userId && !memberBoardIds.has(b.id)) continue;
      if (params.meetingId && b.meeting_id !== params.meetingId) continue;
      if (params.roomId && b.room_id !== params.roomId.toLowerCase().trim()) continue;
      if (params.search?.trim() && !b.title.toLowerCase().includes(params.search.trim().toLowerCase())) continue;
      results.push({ ...b });
    }
    return results.sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime()).slice(0, 100);
  }

  public async listBoardsByRoomId(roomId: string): Promise<WhiteboardRecord[]> {
    const normalized = roomId.toLowerCase().trim();
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'SELECT * FROM whiteboards WHERE room_id = $1 AND deleted_at IS NULL ORDER BY updated_at DESC',
        [normalized]
      );
      return res.rows.map((r) => this.normalizeBoard(r));
    }

    return Array.from(this.inMemoryBoards.values())
      .filter((b) => !b.deleted_at && b.room_id === normalized)
      .map((b) => ({ ...b }))
      .sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime());
  }

  public async updateBoard(
    boardId: string,
    updates: Partial<Pick<WhiteboardRecord, 'title' | 'access_mode' | 'default_role' | 'owner_id' | 'object_count' | 'last_edited_by' | 'deleted_at' | 'share_token' | 'meeting_id' | 'room_id'>>
  ): Promise<WhiteboardRecord | null> {
    const now = new Date();
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const sets: string[] = ['updated_at = $1'];
      const vals: any[] = [now];
      let idx = 2;

      const fieldMap: Array<[keyof typeof updates, string]> = [
        ['title', 'title'],
        ['access_mode', 'access_mode'],
        ['default_role', 'default_role'],
        ['owner_id', 'owner_id'],
        ['object_count', 'object_count'],
        ['last_edited_by', 'last_edited_by'],
        ['deleted_at', 'deleted_at'],
        ['share_token', 'share_token'],
        ['meeting_id', 'meeting_id'],
        ['room_id', 'room_id'],
      ];

      for (const [prop, col] of fieldMap) {
        if (updates[prop] !== undefined) {
          sets.push(`${col} = $${idx++}`);
          vals.push(updates[prop]);
        }
      }

      vals.push(boardId);
      const res = await pool.query(
        `UPDATE whiteboards SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
        vals
      );
      return res.rows[0] ? this.normalizeBoard(res.rows[0]) : null;
    }

    const existing = this.inMemoryBoards.get(boardId);
    if (!existing) return null;
    const updated: WhiteboardRecord = { ...existing, ...updates, updated_at: now };
    this.inMemoryBoards.set(boardId, updated);
    return { ...updated };
  }

  public async hardDeleteBoard(boardId: string): Promise<boolean> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query('DELETE FROM whiteboards WHERE id = $1', [boardId]);
      return (res.rowCount || 0) > 0;
    }
    const existed = this.inMemoryBoards.delete(boardId);
    this.inMemoryDocuments.delete(boardId);
    this.inMemoryHistory.delete(boardId);
    for (const key of Array.from(this.inMemoryMemberships.keys())) {
      if (key.startsWith(`${boardId}:`)) this.inMemoryMemberships.delete(key);
    }
    for (const [cId, c] of Array.from(this.inMemoryComments.entries())) {
      if (c.whiteboard_id === boardId) this.inMemoryComments.delete(cId);
    }
    return existed;
  }

  public async getMembership(boardId: string, userId: string): Promise<WhiteboardMembershipRecord | null> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        `SELECT m.*, u.name as user_name, u.email as user_email
         FROM whiteboard_memberships m
         JOIN users u ON u.id = m.user_id
         WHERE m.whiteboard_id = $1 AND m.user_id = $2 LIMIT 1`,
        [boardId, userId]
      );
      return res.rows[0] ? this.normalizeMembership(res.rows[0]) : null;
    }
    const m = this.inMemoryMemberships.get(`${boardId}:${userId}`);
    return m ? { ...m } : null;
  }

  public async listMemberships(boardId: string): Promise<WhiteboardMembershipRecord[]> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        `SELECT m.*, u.name as user_name, u.email as user_email
         FROM whiteboard_memberships m
         JOIN users u ON u.id = m.user_id
         WHERE m.whiteboard_id = $1
         ORDER BY m.joined_at ASC`,
        [boardId]
      );
      return res.rows.map((r) => this.normalizeMembership(r));
    }

    const items: WhiteboardMembershipRecord[] = [];
    for (const m of this.inMemoryMemberships.values()) {
      if (m.whiteboard_id === boardId) items.push({ ...m });
    }
    return items.sort((a, b) => a.joined_at.getTime() - b.joined_at.getTime());
  }

  public async upsertMembership(params: {
    boardId: string;
    userId: string;
    role: WhiteboardRole;
    invitedBy?: string | null;
    userName?: string | null;
    userEmail?: string;
  }): Promise<WhiteboardMembershipRecord> {
    const id = uuidv4();
    const now = new Date();
    const permissions = {
      canEdit: params.role === 'owner' || params.role === 'editor',
      canComment: params.role !== 'viewer',
      canShare: params.role === 'owner',
      canDelete: params.role === 'owner',
    };

    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        `INSERT INTO whiteboard_memberships (id, whiteboard_id, user_id, role, permissions, invited_by, joined_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (whiteboard_id, user_id) DO UPDATE SET
           role = EXCLUDED.role,
           permissions = EXCLUDED.permissions
         RETURNING *`,
        [id, params.boardId, params.userId, params.role, JSON.stringify(permissions), params.invitedBy || null, now]
      );
      return this.normalizeMembership({
        ...res.rows[0],
        user_name: params.userName,
        user_email: params.userEmail,
      });
    }

    const key = `${params.boardId}:${params.userId}`;
    const existing = this.inMemoryMemberships.get(key);
    const record: WhiteboardMembershipRecord = {
      id: existing?.id || id,
      whiteboard_id: params.boardId,
      user_id: params.userId,
      role: params.role,
      permissions,
      invited_by: existing?.invited_by || params.invitedBy || null,
      joined_at: existing?.joined_at || now,
      user_name: params.userName ?? existing?.user_name,
      user_email: params.userEmail ?? existing?.user_email,
    };
    this.inMemoryMemberships.set(key, record);
    return { ...record };
  }

  public async updateNonOwnerMembershipsRole(
    boardId: string,
    ownerId: string,
    nextRole: 'editor' | 'commenter' | 'viewer'
  ): Promise<void> {
    const permissions = {
      canEdit: nextRole === 'editor',
      canComment: nextRole !== 'viewer',
      canShare: false,
      canDelete: false,
    };

    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      await pool.query(
        `UPDATE whiteboard_memberships
         SET role = $3, permissions = $4
         WHERE whiteboard_id = $1 AND user_id <> $2`,
        [boardId, ownerId, nextRole, JSON.stringify(permissions)]
      );
      return;
    }

    for (const [key, membership] of this.inMemoryMemberships.entries()) {
      if (membership.whiteboard_id === boardId && membership.user_id !== ownerId) {
        this.inMemoryMemberships.set(key, {
          ...membership,
          role: nextRole,
          permissions,
        });
      }
    }
  }

  public async removeMembership(boardId: string, userId: string): Promise<boolean> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'DELETE FROM whiteboard_memberships WHERE whiteboard_id = $1 AND user_id = $2',
        [boardId, userId]
      );
      return (res.rowCount || 0) > 0;
    }
    return this.inMemoryMemberships.delete(`${boardId}:${userId}`);
  }

  public async getDocument(boardId: string): Promise<WhiteboardDocumentRecord | null> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'SELECT * FROM whiteboard_documents WHERE whiteboard_id = $1 LIMIT 1',
        [boardId]
      );
      return res.rows[0] ? this.normalizeDocument(res.rows[0]) : null;
    }
    const doc = this.inMemoryDocuments.get(boardId);
    return doc ? { ...doc, serialized_document: JSON.parse(JSON.stringify(doc.serialized_document)) } : null;
  }

  public async saveDocumentAndAppendHistory(params: {
    boardId: string;
    document: SerializedWhiteboardDocument;
    actorId: string;
    operation: Record<string, any>;
    objectCount: number;
  }): Promise<WhiteboardDocumentRecord> {
    const now = new Date();
    const historyId = uuidv4();

    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const docRes = await client.query(
          `UPDATE whiteboard_documents
           SET serialized_document = $1,
               document_version = document_version + 1,
               updated_at = $2
           WHERE whiteboard_id = $3
           RETURNING *`,
          [JSON.stringify(params.document), now, params.boardId]
        );
        const saved = docRes.rows[0]
          ? this.normalizeDocument(docRes.rows[0])
          : await (async () => {
              const ins = await client.query(
                `INSERT INTO whiteboard_documents (id, whiteboard_id, document_version, serialized_document, updated_at)
                 VALUES ($1, $2, 1, $3, $4) RETURNING *`,
                [uuidv4(), params.boardId, JSON.stringify(params.document), now]
              );
              return this.normalizeDocument(ins.rows[0]);
            })();

        await client.query(
          `INSERT INTO whiteboard_history (id, whiteboard_id, document_version, operation, actor_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [historyId, params.boardId, saved.document_version, JSON.stringify(params.operation), params.actorId, now]
        );

        await client.query(
          `UPDATE whiteboards SET object_count = $1, last_edited_by = $2, updated_at = $3 WHERE id = $4`,
          [params.objectCount, params.actorId, now, params.boardId]
        );

        await client.query('COMMIT');
        return saved;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }

    const existing = this.inMemoryDocuments.get(params.boardId);
    const nextVersion = existing ? existing.document_version + 1 : 1;
    const saved: WhiteboardDocumentRecord = {
      id: existing?.id || uuidv4(),
      whiteboard_id: params.boardId,
      document_version: nextVersion,
      serialized_document: JSON.parse(JSON.stringify(params.document)),
      updated_at: now,
    };
    this.inMemoryDocuments.set(params.boardId, saved);

    const historyList = this.inMemoryHistory.get(params.boardId) || [];
    historyList.unshift({
      id: historyId,
      whiteboard_id: params.boardId,
      document_version: nextVersion,
      operation: params.operation,
      actor_id: params.actorId,
      created_at: now,
    });
    if (historyList.length > 500) historyList.length = 500;
    this.inMemoryHistory.set(params.boardId, historyList);

    const board = this.inMemoryBoards.get(params.boardId);
    if (board) {
      this.inMemoryBoards.set(params.boardId, {
        ...board,
        object_count: params.objectCount,
        last_edited_by: params.actorId,
        updated_at: now,
      });
    }

    return { ...saved };
  }

  public async listHistory(boardId: string, limit = 50, sinceVersion?: number): Promise<WhiteboardHistoryRecord[]> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = sinceVersion !== undefined
        ? await pool.query(
            `SELECT * FROM whiteboard_history
             WHERE whiteboard_id = $1 AND document_version > $2
             ORDER BY document_version ASC LIMIT $3`,
            [boardId, sinceVersion, limit]
          )
        : await pool.query(
            `SELECT * FROM whiteboard_history
             WHERE whiteboard_id = $1
             ORDER BY document_version DESC LIMIT $2`,
            [boardId, limit]
          );
      return res.rows.map((r) => ({
        id: r.id,
        whiteboard_id: r.whiteboard_id,
        document_version: Number(r.document_version),
        operation: typeof r.operation === 'string' ? JSON.parse(r.operation) : r.operation,
        actor_id: r.actor_id,
        created_at: new Date(r.created_at),
      }));
    }

    const list = this.inMemoryHistory.get(boardId) || [];
    if (sinceVersion !== undefined) {
      return list
        .filter((h) => h.document_version > sinceVersion)
        .sort((a, b) => a.document_version - b.document_version)
        .slice(0, limit);
    }
    return list.slice(0, limit);
  }

  public async listComments(boardId: string): Promise<WhiteboardCommentRecord[]> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        `SELECT * FROM whiteboard_comments
         WHERE whiteboard_id = $1 AND deleted_at IS NULL
         ORDER BY created_at ASC`,
        [boardId]
      );
      return res.rows.map((r) => this.normalizeComment(r));
    }

    return Array.from(this.inMemoryComments.values())
      .filter((c) => c.whiteboard_id === boardId && !c.deleted_at)
      .map((c) => ({ ...c, reactions: { ...c.reactions } }))
      .sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
  }

  public async findCommentById(commentId: string): Promise<WhiteboardCommentRecord | null> {
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const res = await pool.query(
        'SELECT * FROM whiteboard_comments WHERE id = $1 AND deleted_at IS NULL LIMIT 1',
        [commentId]
      );
      return res.rows[0] ? this.normalizeComment(res.rows[0]) : null;
    }
    const c = this.inMemoryComments.get(commentId);
    if (!c || c.deleted_at) return null;
    return { ...c, reactions: { ...c.reactions } };
  }

  public async createComment(params: {
    boardId: string;
    objectId?: string | null;
    parentId?: string | null;
    authorId: string;
    authorName: string;
    body: string;
    x: number;
    y: number;
  }): Promise<WhiteboardCommentRecord> {
    const id = uuidv4();
    const now = new Date();
    const comment: WhiteboardCommentRecord = {
      id,
      whiteboard_id: params.boardId,
      object_id: params.objectId || null,
      parent_id: params.parentId || null,
      author_id: params.authorId,
      author_name: params.authorName,
      body: params.body,
      x: params.x,
      y: params.y,
      resolved: false,
      resolved_by: null,
      reactions: {},
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      await pool.query(
        `INSERT INTO whiteboard_comments
         (id, whiteboard_id, object_id, parent_id, author_id, author_name, body, x, y, resolved, reactions, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, '{}'::jsonb, $10, $11)`,
        [
          comment.id,
          comment.whiteboard_id,
          comment.object_id,
          comment.parent_id,
          comment.author_id,
          comment.author_name,
          comment.body,
          comment.x,
          comment.y,
          comment.created_at,
          comment.updated_at,
        ]
      );
    } else {
      this.inMemoryComments.set(comment.id, comment);
    }
    return { ...comment };
  }

  public async updateComment(
    commentId: string,
    updates: Partial<Pick<WhiteboardCommentRecord, 'body' | 'resolved' | 'resolved_by' | 'reactions' | 'deleted_at'>>
  ): Promise<WhiteboardCommentRecord | null> {
    const now = new Date();
    if (isUsingPostgres()) {
      const pool = getDatabasePool()!;
      const sets: string[] = ['updated_at = $1'];
      const vals: any[] = [now];
      let idx = 2;
      if (updates.body !== undefined) { sets.push(`body = $${idx++}`); vals.push(updates.body); }
      if (updates.resolved !== undefined) { sets.push(`resolved = $${idx++}`); vals.push(updates.resolved); }
      if (updates.resolved_by !== undefined) { sets.push(`resolved_by = $${idx++}`); vals.push(updates.resolved_by); }
      if (updates.reactions !== undefined) { sets.push(`reactions = $${idx++}`); vals.push(JSON.stringify(updates.reactions)); }
      if (updates.deleted_at !== undefined) { sets.push(`deleted_at = $${idx++}`); vals.push(updates.deleted_at); }
      vals.push(commentId);
      const res = await pool.query(
        `UPDATE whiteboard_comments SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
        vals
      );
      return res.rows[0] ? this.normalizeComment(res.rows[0]) : null;
    }

    const existing = this.inMemoryComments.get(commentId);
    if (!existing) return null;
    const updated: WhiteboardCommentRecord = { ...existing, ...updates, updated_at: now };
    this.inMemoryComments.set(commentId, updated);
    return { ...updated, reactions: { ...updated.reactions } };
  }
}

export const whiteboardRepository = new WhiteboardRepository();
