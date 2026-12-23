import { AnyAction } from 'redux';

import ReducerRegistry from '../base/redux/ReducerRegistry';

import {
    WB_APPLY_LOCAL_OPS,
    WB_APPLY_REMOTE_OPS,
    WB_DELETE_COMMENT,
    WB_LOAD_SUCCESS,
    WB_REDO,
    WB_RESET,
    WB_SET_CAMERA,
    WB_SET_COLLABORATORS,
    WB_SET_COMMENTS,
    WB_SET_DOC_VERSION,
    WB_SET_ERROR,
    WB_SET_LOADING,
    WB_SET_MEETING_BOARDS,
    WB_SET_MEMBERS,
    WB_SET_OPEN,
    WB_SET_ROLE,
    WB_SET_SAVE_STATUS,
    WB_SET_SELECTION,
    WB_SET_SHARED_BOARD,
    WB_SET_TOOL,
    WB_UNDO,
    WB_UPDATE_BOARD_META,
    WB_UPDATE_CURSOR,
    WB_UPDATE_TOOL_SETTINGS,
    WB_UPSERT_COMMENT
} from './actionTypes';
import { applyOperationToDocument, createEmptyDocument, refreshOpsTimestamps } from './crdt';
import { ICollabWhiteboardState, WhiteboardOperation } from './types';

const DEFAULT_STATE: ICollabWhiteboardState = {
    isOpen: false,
    isLoading: false,
    error: null,
    activeBoard: null,
    role: 'editor',
    documentVersion: 1,
    document: createEmptyDocument(),
    members: [],
    comments: [],
    collaborators: [],
    meetingBoards: [],
    selectedIds: [],
    sharedBoardDefaultRole: null,
    sharedBoardId: null,
    sharedBoardNonce: null,
    sharedBoardTitle: null,
    activeTool: 'select',
    camera: { x: 0, y: 0, zoom: 1 },
    saveStatus: 'saved',
    undoStack: [],
    redoStack: [],
    toolSettings: {
        strokeColor: '#0f172a',
        fillColor: '#eff6ff',
        strokeWidth: 3,
        highlighterWidth: 22,
        highlighterOpacity: 0.4,
        strokeStyle: 'solid',
        fontSize: 18,
        fontWeight: 'normal',
        stickyColor: '#fef08a'
    }
};

function applyBatch(doc: ICollabWhiteboardState['document'], ops: WhiteboardOperation[]) {
    let next = doc;

    for (const op of ops) {
        next = applyOperationToDocument(next, op);
    }

    return next;
}

ReducerRegistry.register(
    'features/collab-whiteboard',
    (state: ICollabWhiteboardState = DEFAULT_STATE, action: AnyAction): ICollabWhiteboardState => {
        switch (action.type) {
        case WB_SET_OPEN:
            return { ...state, isOpen: Boolean(action.isOpen) };

        case WB_SET_ROLE:
            return {
                ...state,
                role: action.role,
                activeBoard: state.activeBoard
                    ? { ...state.activeBoard, defaultRole: action.role === 'owner' ? state.activeBoard.defaultRole : action.role }
                    : state.activeBoard
            };

        case WB_SET_SHARED_BOARD:
            return {
                ...state,
                sharedBoardDefaultRole: action.payload?.defaultRole ?? null,
                sharedBoardId: action.payload?.boardId ?? null,
                sharedBoardNonce: action.payload?.shareNonce ?? null,
                sharedBoardTitle: action.payload?.title ?? null
            };

        case WB_SET_LOADING:
            return { ...state, isLoading: Boolean(action.isLoading) };

        case WB_SET_ERROR:
            return { ...state, error: action.error ?? null };

        case WB_LOAD_SUCCESS: {
            const { board, role, document, documentVersion, members, comments } = action.payload;

            return {
                ...state,
                isLoading: false,
                error: null,
                activeBoard: board,
                role,
                document: document || createEmptyDocument(),
                documentVersion: documentVersion || 1,
                members: members || [],
                comments: comments || [],
                selectedIds: [],
                undoStack: [],
                redoStack: [],
                saveStatus: 'saved'
            };
        }

        case WB_SET_MEETING_BOARDS:
            return { ...state, meetingBoards: action.boards || [] };

        case WB_SET_TOOL:
            return { ...state, activeTool: action.tool };

        case WB_UPDATE_TOOL_SETTINGS:
            return {
                ...state,
                toolSettings: { ...state.toolSettings, ...(action.settings || {}) }
            };

        case WB_SET_CAMERA:
            return { ...state, camera: action.camera };

        case WB_SET_SELECTION:
            return { ...state, selectedIds: action.selectedIds || [] };

        case WB_APPLY_LOCAL_OPS: {
            const ops: WhiteboardOperation[] = action.operations || [];
            const inv: WhiteboardOperation[] = action.inverseOperations || [];
            const nextDoc = applyBatch(state.document, ops);
            const nextUndo = action.recordHistory && inv.length > 0
                ? [ ...state.undoStack.slice(-79), { forwardOps: ops, inverseOps: inv } ]
                : state.undoStack;

            return {
                ...state,
                document: nextDoc,
                undoStack: nextUndo,
                redoStack: action.recordHistory ? [] : state.redoStack
            };
        }

        case WB_APPLY_REMOTE_OPS: {
            const ops: WhiteboardOperation[] = action.operations || [];
            const nextDoc = applyBatch(state.document, ops);

            return {
                ...state,
                document: nextDoc,
                documentVersion: action.documentVersion
                    ? Math.max(state.documentVersion, action.documentVersion)
                    : state.documentVersion
            };
        }

        case WB_UNDO: {
            if (state.undoStack.length === 0) return state;
            const entry = state.undoStack[state.undoStack.length - 1];
            const opsToApply = action.ops || refreshOpsTimestamps(entry.inverseOps, action.actorId || 'local');
            const nextDoc = applyBatch(state.document, opsToApply);

            return {
                ...state,
                document: nextDoc,
                undoStack: state.undoStack.slice(0, -1),
                redoStack: [ ...state.redoStack.slice(-79), entry ]
            };
        }

        case WB_REDO: {
            if (state.redoStack.length === 0) return state;
            const entry = state.redoStack[state.redoStack.length - 1];
            const opsToApply = action.ops || refreshOpsTimestamps(entry.forwardOps, action.actorId || 'local');
            const nextDoc = applyBatch(state.document, opsToApply);

            return {
                ...state,
                document: nextDoc,
                undoStack: [ ...state.undoStack.slice(-79), entry ],
                redoStack: state.redoStack.slice(0, -1)
            };
        }

        case WB_SET_SAVE_STATUS:
            return { ...state, saveStatus: action.saveStatus };

        case WB_SET_DOC_VERSION:
            return {
                ...state,
                documentVersion: Math.max(state.documentVersion, Number(action.documentVersion || 1))
            };

        case WB_UPDATE_BOARD_META:
            return state.activeBoard
                ? { ...state, activeBoard: { ...state.activeBoard, ...action.board } }
                : state;

        case WB_SET_COLLABORATORS:
            return { ...state, collaborators: action.collaborators || [] };

        case WB_UPDATE_CURSOR: {
            const p = action.presence;
            const idx = state.collaborators.findIndex(c => c.socketId === p.socketId);

            if (idx === -1) {
                return { ...state, collaborators: [ ...state.collaborators, p ] };
            }
            const next = [ ...state.collaborators ];

            next[idx] = { ...next[idx], ...p };

            return { ...state, collaborators: next };
        }

        case WB_SET_MEMBERS:
            return { ...state, members: action.members || [] };

        case WB_SET_COMMENTS:
            return { ...state, comments: action.comments || [] };

        case WB_UPSERT_COMMENT: {
            const c = action.comment;
            const exists = state.comments.some(x => x.id === c.id);

            return {
                ...state,
                comments: exists
                    ? state.comments.map(x => (x.id === c.id ? c : x))
                    : [ ...state.comments, c ]
            };
        }

        case WB_DELETE_COMMENT:
            return {
                ...state,
                comments: state.comments.filter(c => c.id !== action.commentId)
            };

        case WB_RESET:
            return DEFAULT_STATE;
        }

        return state;
    }
);
