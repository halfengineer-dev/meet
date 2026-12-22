import { describe, expect, it, beforeAll } from 'vitest';
import { userRepository } from '../src/db/repositories/user-repository';
import { whiteboardService } from '../src/whiteboards/whiteboard-service';
import {
  applyWhiteboardOperation,
  createEmptyDocument,
  mergeDocuments,
  validateOperation,
} from '../src/whiteboards/whiteboard-crdt';

describe('Collaborative Whiteboard Backend & CRDT Engine', () => {
  let ownerId: string;
  let editorId: string;
  let commenterId: string;
  let viewerId: string;
  let outsiderId: string;

  beforeAll(async () => {
    const owner = await userRepository.createUser({
      name: 'Alice Owner',
      email: `alice-wb-${Date.now()}@faceonn.test`,
      password_hash: 'hash',
    });
    const editor = await userRepository.createUser({
      name: 'Bob Editor',
      email: `bob-wb-${Date.now()}@faceonn.test`,
      password_hash: 'hash',
    });
    const commenter = await userRepository.createUser({
      name: 'Carol Commenter',
      email: `carol-wb-${Date.now()}@faceonn.test`,
      password_hash: 'hash',
    });
    const viewer = await userRepository.createUser({
      name: 'Dave Viewer',
      email: `dave-wb-${Date.now()}@faceonn.test`,
      password_hash: 'hash',
    });
    const outsider = await userRepository.createUser({
      name: 'Eve Outsider',
      email: `eve-wb-${Date.now()}@faceonn.test`,
      password_hash: 'hash',
    });

    ownerId = owner.id;
    editorId = editor.id;
    commenterId = commenter.id;
    viewerId = viewer.id;
    outsiderId = outsider.id;
  });

  it('merges concurrent field edits and nested map updates without losing work', () => {
    let doc = createEmptyDocument();

    const createOp = validateOperation({
      opId: 'op-1',
      type: 'upsert_object',
      hlc: { ts: 1000, actor: ownerId },
      object: {
        id: 'sticky-1',
        type: 'sticky',
        x: 100,
        y: 120,
        width: 220,
        height: 180,
        text: 'Initial note',
        style: { fill: '#fef08a', textColor: '#0f172a' },
        createdBy: ownerId,
        updatedBy: ownerId,
        createdAt: 1000,
        updatedAt: 1000,
        _hlc: { ts: 1000, actor: ownerId },
      },
    }, ownerId)!;

    doc = applyWhiteboardOperation(doc, createOp).document;

    // User A edits text at ts=1010; User B moves sticky at ts=1012
    const patchText = validateOperation({
      opId: 'op-2',
      type: 'patch_object',
      objectId: 'sticky-1',
      fields: { text: 'Updated by Alice' },
      hlc: { ts: 1010, actor: ownerId },
    }, ownerId)!;

    const patchPos = validateOperation({
      opId: 'op-3',
      type: 'patch_object',
      objectId: 'sticky-1',
      fields: { x: 420, y: 280 },
      hlc: { ts: 1012, actor: editorId },
    }, editorId)!;

    // Stale edit from ts=995 attempting to revert text
    const staleText = validateOperation({
      opId: 'op-stale',
      type: 'patch_object',
      objectId: 'sticky-1',
      fields: { text: 'Stale overwrite' },
      hlc: { ts: 995, actor: editorId },
    }, editorId)!;

    doc = applyWhiteboardOperation(doc, patchText).document;
    doc = applyWhiteboardOperation(doc, patchPos).document;
    doc = applyWhiteboardOperation(doc, staleText).document;

    expect(doc.objects['sticky-1'].text).toBe('Updated by Alice');
    expect(doc.objects['sticky-1'].x).toBe(420);
    expect(doc.objects['sticky-1'].y).toBe(280);

    // Concurrent table cell edits via patch_nested
    const createTable = validateOperation({
      opId: 'op-tbl',
      type: 'upsert_object',
      hlc: { ts: 1020, actor: ownerId },
      object: {
        id: 'table-1',
        type: 'table',
        x: 50,
        y: 50,
        width: 500,
        height: 300,
        data: { columns: ['col-1', 'col-2'], rows: ['row-1'], cells: {} },
        createdBy: ownerId,
        updatedBy: ownerId,
        createdAt: 1020,
        updatedAt: 1020,
        _hlc: { ts: 1020, actor: ownerId },
      },
    }, ownerId)!;
    doc = applyWhiteboardOperation(doc, createTable).document;

    const cellA = validateOperation({
      opId: 'op-cell-a',
      type: 'patch_nested',
      objectId: 'table-1',
      nestedMapField: 'cells',
      nestedKey: 'row-1:col-1',
      nestedValue: { value: 'Q1 Revenue' },
      hlc: { ts: 1030, actor: ownerId },
    }, ownerId)!;
    const cellB = validateOperation({
      opId: 'op-cell-b',
      type: 'patch_nested',
      objectId: 'table-1',
      nestedMapField: 'cells',
      nestedKey: 'row-1:col-2',
      nestedValue: { value: '$1.2M' },
      hlc: { ts: 1031, actor: editorId },
    }, editorId)!;

    doc = applyWhiteboardOperation(doc, cellA).document;
    doc = applyWhiteboardOperation(doc, cellB).document;

    expect(doc.objects['table-1'].data?.cells['row-1:col-1'].value).toBe('Q1 Revenue');
    expect(doc.objects['table-1'].data?.cells['row-1:col-2'].value).toBe('$1.2M');
  });

  it('rejects malformed payloads and sanitizes XSS scripts', () => {
    const badCoord = validateOperation({
      opId: 'bad-1',
      type: 'upsert_object',
      hlc: { ts: 1000, actor: ownerId },
      object: { id: 'o1', type: 'rect', x: Number.NaN, y: 0, width: 100, height: 100 },
    }, ownerId);
    expect(badCoord).toBeNull();

    const badType = validateOperation({
      opId: 'bad-2',
      type: 'upsert_object',
      hlc: { ts: 1000, actor: ownerId },
      object: { id: 'o2', type: 'iframe_hack', x: 0, y: 0, width: 100, height: 100 },
    }, ownerId);
    expect(badType).toBeNull();

    const xssOp = validateOperation({
      opId: 'xss-1',
      type: 'upsert_object',
      hlc: { ts: 1000, actor: ownerId },
      object: {
        id: 'text-1',
        type: 'text',
        x: 10,
        y: 20,
        width: 200,
        height: 40,
        text: '<script>alert(1)</script>Hello Board',
      },
    }, ownerId)!;
    expect(xssOp.object?.text).toBe('alert(1)Hello Board');
  });

  it('enforces Owner / Editor / Commenter / Viewer / Outsider RBAC on board operations & comments', async () => {
    const { board } = await whiteboardService.createBoard({
      userId: ownerId,
      title: 'Product Brainstorming — Faceonn',
    });

    const editorUser = await userRepository.findById(editorId);
    const commenterUser = await userRepository.findById(commenterId);
    const viewerUser = await userRepository.findById(viewerId);

    await whiteboardService.upsertCollaborator({
      boardId: board.id,
      actorId: ownerId,
      email: editorUser!.email,
      role: 'editor',
    });
    await whiteboardService.upsertCollaborator({
      boardId: board.id,
      actorId: ownerId,
      email: commenterUser!.email,
      role: 'commenter',
    });
    await whiteboardService.upsertCollaborator({
      boardId: board.id,
      actorId: ownerId,
      email: viewerUser!.email,
      role: 'viewer',
    });

    // Outsider denied read
    await expect(whiteboardService.getBoardWithAccess(board.id, outsiderId)).rejects.toThrow(/access/i);

    // Editor can add objects
    const addRes = await whiteboardService.applyOperations(board.id, editorId, [
      {
        opId: 'ed-op-1',
        type: 'upsert_object',
        hlc: { ts: Date.now(), actor: editorId },
        object: {
          id: 'shape-1',
          type: 'rect',
          x: 50,
          y: 50,
          width: 140,
          height: 90,
          text: 'Auth Service',
        },
      },
    ]);
    expect(addRes.acceptedOps).toHaveLength(1);

    // Commenter cannot edit canvas objects, but can add comments & reactions
    await expect(
      whiteboardService.applyOperations(board.id, commenterId, [
        {
          opId: 'com-op-1',
          type: 'upsert_object',
          hlc: { ts: Date.now(), actor: commenterId },
          object: { id: 'illegal', type: 'rect', x: 0, y: 0, width: 10, height: 10 },
        },
      ])
    ).rejects.toThrow(/edit permission/i);

    const comment = await whiteboardService.addComment({
      boardId: board.id,
      userId: commenterId,
      userName: 'Carol Commenter',
      objectId: 'shape-1',
      body: 'Should we add rate limiting here?',
      x: 80,
      y: 80,
    });
    expect(comment.body).toBe('Should we add rate limiting here?');

    // Viewer cannot comment or edit
    await expect(
      whiteboardService.addComment({
        boardId: board.id,
        userId: viewerId,
        userName: 'Dave Viewer',
        body: 'Viewer comment',
      })
    ).rejects.toThrow(/comment permission/i);

    // Reaction toggle
    const reacted = await whiteboardService.toggleCommentReaction(board.id, comment.id, ownerId, '👍');
    expect(reacted?.reactions['👍']).toContain(ownerId);

    // Duplicate & delete/restore lifecycle
    const dup = await whiteboardService.duplicateBoard(board.id, editorId, 'Copy of Brainstorming');
    expect(dup.board.title).toBe('Copy of Brainstorming');
    expect(dup.document.serialized_document.objects['shape-1']?.text).toBe('Auth Service');

    // Non-owner cannot delete original board
    await expect(whiteboardService.deleteBoard(board.id, editorId)).rejects.toThrow(/owner/i);

    // Owner soft-deletes -> edits rejected -> owner restores
    await whiteboardService.deleteBoard(board.id, ownerId);
    await expect(
      whiteboardService.applyOperations(board.id, ownerId, [
        {
          opId: 'del-op',
          type: 'delete_object',
          objectId: 'shape-1',
          hlc: { ts: Date.now(), actor: ownerId },
        },
      ])
    ).rejects.toThrow(/not found|deleted/i);

    const restored = await whiteboardService.restoreBoard(board.id, ownerId);
    expect(restored.deleted_at).toBeNull();

    // Document merge does not overwrite newer server objects
    const serverDoc = (await whiteboardService.getBoardWithAccess(board.id, ownerId)).document.serialized_document;
    const staleDoc = createEmptyDocument();
    staleDoc.objects['shape-1'] = {
      ...serverDoc.objects['shape-1'],
      text: 'Old stale title',
      _hlc: { ts: 1, actor: editorId },
      _fieldClocks: { text: { ts: 1, actor: editorId } },
    };
    const merged = mergeDocuments(serverDoc, staleDoc, editorId);
    expect(merged.objects['shape-1'].text).toBe('Auth Service');
  });
});
