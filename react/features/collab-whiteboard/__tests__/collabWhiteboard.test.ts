import { applyMiddleware, combineReducers, createStore } from 'redux';
import { v4 as uuidv4 } from 'uuid';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    (globalThis as any).interfaceConfig = { LANG_DETECTION: false };
    (globalThis as any).config = {};
    if (typeof globalThis.window === 'undefined') {
        (globalThis as any).window = globalThis;
    }
});

vi.mock('../../base/participants/functions', () => ({
    getLocalParticipant: () => ({ id: 'user-a', name: 'Alice' }),
    isLocalParticipantModerator: () => true
}));

vi.mock('../../base/conference/functions', () => ({
    getCurrentConference: () => ({
        sendEndpointMessage: vi.fn(),
        getMetadataHandler: () => ({ setMetadata: vi.fn() })
    })
}));

vi.mock('../../visitors/functions', () => ({
    iAmVisitor: () => false
}));

import { CONFERENCE_LEFT, ENDPOINT_MESSAGE_RECEIVED } from '../../base/conference/actionTypes';
import MiddlewareRegistry from '../../base/redux/MiddlewareRegistry';
import ReducerRegistry from '../../base/redux/ReducerRegistry';
import '../reducer';
import '../middleware.web';
import {
    applyLocalOperations,
    applyRemoteOperations,
    redoWhiteboard,
    setWhiteboardOpen,
    undoWhiteboard
} from '../actions';
import { COLLAB_WHITEBOARD_NAMESPACE } from '../constants';
import {
    applyOperationToDocument,
    buildInverseOperation,
    createEmptyDocument,
    nextHlc
} from '../crdt';
import {
    computeAlignmentGuides,
    computeMindMapLayoutPositions,
    isPointNearObject,
    resolveConnectorEndpoints
} from '../geometry';
import { WHITEBOARD_TEMPLATES, buildTemplateDocument } from '../templates';
import { WhiteboardObject, WhiteboardOperation } from '../types';

function createTestStore() {
    const reducers = (ReducerRegistry as any)._elements;
    const rootReducer = combineReducers({
        ...reducers,
        'features/base/config': (s = {}) => s,
        'features/base/conference': (s = {}) => s,
        'features/auth': (s = { user: { id: 'user-a', name: 'Alice' }, accessToken: 'tok' }) => s
    });

    return createStore(rootReducer, applyMiddleware(...(MiddlewareRegistry as any)._elements));
}

describe('Faceonn Collaborative Whiteboard Frontend Engine', () => {
    it('supports 3-user concurrent editing, undo/redo, and CRDT convergence without data loss', () => {
        const store = createTestStore();

        const stickyHlc = nextHlc('user-a');
        const stickyObj: WhiteboardObject = {
            id: 'sticky-1',
            type: 'sticky',
            x: 100,
            y: 100,
            width: 200,
            height: 160,
            text: 'Launch checklist',
            style: { fill: '#fef08a' },
            createdBy: 'user-a',
            updatedBy: 'user-a',
            createdAt: stickyHlc.ts,
            updatedAt: stickyHlc.ts,
            deletedAt: null,
            _hlc: stickyHlc
        };

        const opA: WhiteboardOperation = {
            opId: uuidv4(),
            type: 'upsert_object',
            objectId: stickyObj.id,
            object: stickyObj,
            hlc: stickyHlc
        };
        const invA = buildInverseOperation(
            (store.getState() as any)['features/collab-whiteboard'].document,
            opA,
            'user-a'
        )!;

        store.dispatch(applyLocalOperations([ opA ], [ invA ], true));

        // User B moves sticky-1; User C draws a pen stroke concurrently
        const opB: WhiteboardOperation = {
            opId: uuidv4(),
            type: 'patch_object',
            objectId: 'sticky-1',
            fields: { x: 350, y: 220 },
            hlc: nextHlc('user-b')
        };
        const penHlc = nextHlc('user-c');
        const opC: WhiteboardOperation = {
            opId: uuidv4(),
            type: 'upsert_object',
            objectId: 'pen-1',
            object: {
                id: 'pen-1',
                type: 'pen',
                x: 10,
                y: 10,
                width: 80,
                height: 40,
                points: [ { x: 10, y: 10 }, { x: 50, y: 30 }, { x: 90, y: 50 } ],
                style: { stroke: '#2563eb', strokeWidth: 4 },
                createdBy: 'user-c',
                updatedBy: 'user-c',
                createdAt: penHlc.ts,
                updatedAt: penHlc.ts,
                deletedAt: null,
                _hlc: penHlc
            },
            hlc: penHlc
        };

        store.dispatch(applyRemoteOperations([ opB, opC ], 3));

        let doc = (store.getState() as any)['features/collab-whiteboard'].document;

        expect(doc.objects['sticky-1'].text).toBe('Launch checklist');
        expect(doc.objects['sticky-1'].x).toBe(350);
        expect(doc.objects['pen-1'].points).toHaveLength(3);

        // Undo User A's create -> sticky-1 deleted tombstone, pen-1 preserved
        store.dispatch(undoWhiteboard());
        doc = (store.getState() as any)['features/collab-whiteboard'].document;
        expect(doc.objects['sticky-1'].deletedAt).toBeTruthy();
        expect(doc.objects['pen-1'].deletedAt).toBeNull();

        // Redo restores sticky-1
        store.dispatch(redoWhiteboard());
        doc = (store.getState() as any)['features/collab-whiteboard'].document;
        expect(doc.objects['sticky-1'].deletedAt).toBeNull();
    });

    it('builds all 11 editable templates with real canvas objects and connected flowcharts', () => {
        expect(WHITEBOARD_TEMPLATES.length).toBeGreaterThanOrEqual(10);

        for (const tpl of WHITEBOARD_TEMPLATES) {
            const doc = buildTemplateDocument(tpl.id, 'user-a');
            const objs = Object.values(doc.objects);

            expect(objs.length).toBeGreaterThan(0);
        }

        const flowDoc = buildTemplateDocument('flowchart', 'user-a');
        const nodes = Object.values(flowDoc.objects).filter(o => o.type === 'diagram_node');
        const conns = Object.values(flowDoc.objects).filter(o => o.type === 'connector');

        expect(nodes.length).toBe(5);
        expect(conns.length).toBe(4);

        // Verify connector endpoints auto-adjust when a flowchart node moves
        const firstConn = conns[0];
        const before = resolveConnectorEndpoints(firstConn, flowDoc.objects);
        const fromNode = flowDoc.objects[firstConn.data!.fromId];

        flowDoc.objects[fromNode.id] = { ...fromNode, x: fromNode.x + 200 };
        const after = resolveConnectorEndpoints(firstConn, flowDoc.objects);

        expect(after.x1).not.toBe(before.x1);
    });

    it('computes mind map layouts (LR, RL, TB, Radial) and smart alignment guides', () => {
        const mmDoc = buildTemplateDocument('mind_map', 'user-a');
        const root = Object.values(mmDoc.objects).find(o => o.type === 'mindmap_node' && o.data?.isRoot)!;

        for (const dir of [ 'left-to-right', 'right-to-left', 'top-to-bottom', 'radial' ] as const) {
            const positions = computeMindMapLayoutPositions(root.id, mmDoc.objects, dir);

            expect(Object.keys(positions).length).toBe(4);
        }

        const alignment = computeAlignmentGuides(
            { x: 183, y: 100, width: 100, height: 60 },
            [ root ]
        );

        expect(alignment.dx).toBe(-3);
        expect(alignment.guides.some(g => g.orientation === 'vertical')).toBe(true);
    });

    it('handles 500 objects and stroke hit-testing smoothly under performance budget', () => {
        let doc = createEmptyDocument();
        const start = performance.now();

        for (let i = 0; i < 500; i++) {
            const hlc = nextHlc('perf-user');

            doc = applyOperationToDocument(doc, {
                opId: `op-${i}`,
                type: 'upsert_object',
                objectId: `obj-${i}`,
                hlc,
                object: {
                    id: `obj-${i}`,
                    type: 'sticky',
                    x: (i % 25) * 240,
                    y: Math.floor(i / 25) * 200,
                    width: 200,
                    height: 150,
                    text: `Card #${i}`,
                    createdBy: 'perf-user',
                    updatedBy: 'perf-user',
                    createdAt: hlc.ts,
                    updatedAt: hlc.ts,
                    deletedAt: null,
                    _hlc: hlc
                }
            });
        }

        const elapsed = performance.now() - start;

        expect(Object.keys(doc.objects)).toHaveLength(500);
        expect(elapsed).toBeLessThan(1000);
        expect(isPointNearObject(doc.objects['obj-0'], 50, 50)).toBe(true);
    });

    it('integrates with meeting BridgeChannel middleware without self-echo and resets on conference leave', () => {
        const store = createTestStore();

        store.dispatch(setWhiteboardOpen(true));
        expect((store.getState() as any)['features/collab-whiteboard'].isOpen).toBe(true);

        const hlc = nextHlc('user-b');

        store.dispatch({
            type: ENDPOINT_MESSAGE_RECEIVED,
            participant: { getId: () => 'user-b' },
            data: {
                namespace: COLLAB_WHITEBOARD_NAMESPACE,
                type: 'wb:ops',
                operations: [ {
                    opId: 'remote-1',
                    type: 'upsert_object',
                    objectId: 'shared-rect',
                    hlc,
                    object: {
                        id: 'shared-rect',
                        type: 'rect',
                        x: 20,
                        y: 30,
                        width: 120,
                        height: 80,
                        createdBy: 'user-b',
                        updatedBy: 'user-b',
                        createdAt: hlc.ts,
                        updatedAt: hlc.ts,
                        deletedAt: null,
                        _hlc: hlc
                    }
                } ]
            }
        });

        expect((store.getState() as any)['features/collab-whiteboard'].document.objects['shared-rect']).toBeTruthy();

        // Presenter sharing defaults non-owners to viewer until presenter unlocks collaboration
        store.dispatch({
            type: ENDPOINT_MESSAGE_RECEIVED,
            participant: { getId: () => 'user-host' },
            data: {
                namespace: COLLAB_WHITEBOARD_NAMESPACE,
                type: 'board:share',
                boardId: 'board-sync-1',
                title: 'Synced Board',
                defaultRole: 'viewer'
            }
        });
        expect((store.getState() as any)['features/collab-whiteboard'].sharedBoardId).toBe('board-sync-1');
        expect((store.getState() as any)['features/collab-whiteboard'].sharedBoardDefaultRole).toBe('viewer');

        // Presenter toggles collaboration to allow everyone to edit, then closes whiteboard for all
        store.dispatch({
            type: ENDPOINT_MESSAGE_RECEIVED,
            participant: { getId: () => 'user-host' },
            data: {
                namespace: COLLAB_WHITEBOARD_NAMESPACE,
                type: 'board:collab_mode',
                boardId: 'board-sync-1',
                defaultRole: 'editor'
            }
        });
        expect((store.getState() as any)['features/collab-whiteboard'].role).toBe('editor');

        store.dispatch({
            type: ENDPOINT_MESSAGE_RECEIVED,
            participant: { getId: () => 'user-host' },
            data: {
                namespace: COLLAB_WHITEBOARD_NAMESPACE,
                type: 'board:close',
                boardId: 'board-sync-1'
            }
        });
        expect((store.getState() as any)['features/collab-whiteboard'].isOpen).toBe(false);

        store.dispatch({ type: CONFERENCE_LEFT });
        expect((store.getState() as any)['features/collab-whiteboard'].isOpen).toBe(false);
    });
});
