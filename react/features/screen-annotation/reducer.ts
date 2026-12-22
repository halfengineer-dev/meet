import ReducerRegistry from '../base/redux/ReducerRegistry';

import {
    ADD_ANNOTATION_ITEM,
    APPLY_SNAPSHOT_CHUNK,
    CLEAR_ANNOTATIONS,
    ERASE_ANNOTATION_ITEMS,
    PRUNE_LASER_POINTERS,
    PUSH_ANNOTATION_HISTORY,
    REDO_ANNOTATION,
    REMOVE_LASER_POINTER,
    RESET_ANNOTATION_SESSION,
    RESTORE_ANNOTATION_ITEMS,
    SET_ANNOTATION_COLOR,
    SET_ANNOTATION_FONT_SIZE,
    SET_ANNOTATION_PERMISSIONS,
    SET_ANNOTATION_SESSION,
    SET_ANNOTATION_STROKE_WIDTH,
    SET_ANNOTATION_TOOL,
    SET_ANNOTATION_TOOLBAR_OPEN,
    UNDO_ANNOTATION,
    UPDATE_LASER_POINTER
} from './actionTypes';
import {
    DEFAULT_ANNOTATION_COLOR,
    DEFAULT_FONT_SIZE,
    DEFAULT_PERMISSION_MODE,
    DEFAULT_STROKE_WIDTH,
    LASER_FADE_TIMEOUT_MS,
    MAX_ANNOTATIONS_PER_SESSION,
    MAX_HISTORY_DEPTH
} from './constants';
import { AnnotationItem, IScreenAnnotationState } from './types';

const DEFAULT_STATE: IScreenAnnotationState = {
    activeTool: 'pen',
    allowedParticipantIds: [],
    color: DEFAULT_ANNOTATION_COLOR,
    fontSize: DEFAULT_FONT_SIZE,
    isToolbarOpen: false,
    items: [],
    laserPointers: {},
    permissionMode: DEFAULT_PERMISSION_MODE,
    permissionUpdatedAt: 0,
    presenterId: null,
    redoStack: [],
    screenShareParticipantId: null,
    sessionId: null,
    strokeWidth: DEFAULT_STROKE_WIDTH,
    undoStack: []
};

/**
 * Merges incoming annotation items without introducing duplicates, preserving chronological order.
 *
 * @param {AnnotationItem[]} existing - Existing items in the session.
 * @param {AnnotationItem[]} incoming - Incoming items to merge.
 * @returns {AnnotationItem[]}
 */
function mergeUniqueItems(existing: AnnotationItem[], incoming: AnnotationItem[]): AnnotationItem[] {
    if (!incoming.length) {
        return existing;
    }

    const byId = new Map<string, AnnotationItem>();

    for (const item of existing) {
        byId.set(item.id, item);
    }

    for (const item of incoming) {
        byId.set(item.id, item);
    }

    const merged = Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);

    if (merged.length > MAX_ANNOTATIONS_PER_SESSION) {
        return merged.slice(merged.length - MAX_ANNOTATIONS_PER_SESSION);
    }

    return merged;
}

ReducerRegistry.register<IScreenAnnotationState>(
    'features/screen-annotation',
    (state = DEFAULT_STATE, action): IScreenAnnotationState => {
        switch (action.type) {
        case SET_ANNOTATION_SESSION: {
            const isSameSession = state.sessionId && state.sessionId === action.sessionId;

            if (isSameSession) {
                return {
                    ...state,
                    presenterId: action.presenterId,
                    screenShareParticipantId: action.screenShareParticipantId
                };
            }

            return {
                ...state,
                activeTool: state.isToolbarOpen ? state.activeTool : 'pen',
                items: [],
                laserPointers: {},
                presenterId: action.presenterId,
                redoStack: [],
                screenShareParticipantId: action.screenShareParticipantId,
                sessionId: action.sessionId,
                undoStack: []
            };
        }

        case RESET_ANNOTATION_SESSION:
            return {
                ...DEFAULT_STATE,
                color: state.color,
                fontSize: state.fontSize,
                strokeWidth: state.strokeWidth
            };

        case SET_ANNOTATION_TOOLBAR_OPEN:
            return {
                ...state,
                activeTool: action.isOpen ? (state.activeTool === 'pointer' ? 'pen' : state.activeTool) : 'pointer',
                isToolbarOpen: action.isOpen
            };

        case SET_ANNOTATION_TOOL:
            return {
                ...state,
                activeTool: action.tool
            };

        case SET_ANNOTATION_COLOR:
            return {
                ...state,
                color: action.color
            };

        case SET_ANNOTATION_STROKE_WIDTH:
            return {
                ...state,
                strokeWidth: action.strokeWidth
            };

        case SET_ANNOTATION_FONT_SIZE:
            return {
                ...state,
                fontSize: action.fontSize
            };

        case SET_ANNOTATION_PERMISSIONS:
            return {
                ...state,
                allowedParticipantIds: action.allowedParticipantIds,
                permissionMode: action.permissionMode,
                permissionUpdatedAt: action.permissionUpdatedAt
            };

        case ADD_ANNOTATION_ITEM:
            return {
                ...state,
                items: mergeUniqueItems(state.items, [ action.item ])
            };

        case RESTORE_ANNOTATION_ITEMS:
            return {
                ...state,
                items: mergeUniqueItems(state.items, action.items)
            };

        case APPLY_SNAPSHOT_CHUNK:
            return {
                ...state,
                items: action.chunkIndex === 0
                    ? mergeUniqueItems([], action.items)
                    : mergeUniqueItems(state.items, action.items)
            };

        case ERASE_ANNOTATION_ITEMS: {
            const idSet = new Set<string>(action.itemIds);

            if (!idSet.size) {
                return state;
            }

            return {
                ...state,
                items: state.items.filter(item => !idSet.has(item.id))
            };
        }

        case CLEAR_ANNOTATIONS: {
            if (action.scope === 'all') {
                return {
                    ...state,
                    items: []
                };
            }

            if (action.authorId) {
                return {
                    ...state,
                    items: state.items.filter(item => item.authorId !== action.authorId)
                };
            }

            return state;
        }

        case PUSH_ANNOTATION_HISTORY: {
            const nextUndo = [ ...state.undoStack, action.entry ];

            return {
                ...state,
                redoStack: [],
                undoStack: nextUndo.length > MAX_HISTORY_DEPTH
                    ? nextUndo.slice(nextUndo.length - MAX_HISTORY_DEPTH)
                    : nextUndo
            };
        }

        case UNDO_ANNOTATION: {
            if (!state.undoStack.length) {
                return state;
            }

            const entry = state.undoStack[state.undoStack.length - 1];

            return {
                ...state,
                redoStack: [ ...state.redoStack, entry ],
                undoStack: state.undoStack.slice(0, -1)
            };
        }

        case REDO_ANNOTATION: {
            if (!state.redoStack.length) {
                return state;
            }

            const entry = state.redoStack[state.redoStack.length - 1];

            return {
                ...state,
                redoStack: state.redoStack.slice(0, -1),
                undoStack: [ ...state.undoStack, entry ]
            };
        }

        case UPDATE_LASER_POINTER:
            return {
                ...state,
                laserPointers: {
                    ...state.laserPointers,
                    [action.participantId]: {
                        color: action.color,
                        name: action.name,
                        participantId: action.participantId,
                        updatedAt: action.updatedAt,
                        x: action.x,
                        y: action.y
                    }
                }
            };

        case REMOVE_LASER_POINTER: {
            if (!state.laserPointers[action.participantId]) {
                return state;
            }

            const next = { ...state.laserPointers };

            delete next[action.participantId];

            return {
                ...state,
                laserPointers: next
            };
        }

        case PRUNE_LASER_POINTERS: {
            const entries = Object.entries(state.laserPointers);

            if (!entries.length) {
                return state;
            }

            let changed = false;
            const next: typeof state.laserPointers = {};

            for (const [ id, pointer ] of entries) {
                if (action.now - pointer.updatedAt <= LASER_FADE_TIMEOUT_MS) {
                    next[id] = pointer;
                } else {
                    changed = true;
                }
            }

            return changed ? {
                ...state,
                laserPointers: next
            } : state;
        }

        default:
            return state;
        }
    }
);
