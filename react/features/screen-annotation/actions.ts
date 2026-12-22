import {
    ADD_ANNOTATION_ITEM,
    APPLY_SNAPSHOT_CHUNK,
    BROADCAST_CLEAR_ANNOTATIONS,
    BROADCAST_ITEM_ADD,
    BROADCAST_ITEM_ERASE,
    BROADCAST_LASER_HIDE,
    BROADCAST_LASER_MOVE,
    BROADCAST_STROKE_END,
    BROADCAST_STROKE_START,
    BROADCAST_STROKE_UPDATE,
    CLEAR_ANNOTATIONS,
    ERASE_ANNOTATION_ITEMS,
    PRUNE_LASER_POINTERS,
    PUSH_ANNOTATION_HISTORY,
    REDO_ANNOTATION,
    REMOVE_LASER_POINTER,
    REQUEST_ANNOTATION_SNAPSHOT,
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
    UPDATE_ANNOTATION_PERMISSION_POLICY,
    UPDATE_LASER_POINTER
} from './actionTypes';
import {
    AnnotationHistoryEntry,
    AnnotationItem,
    AnnotationPermissionMode,
    AnnotationTool,
    IAnnotationPoint,
    IStrokeAnnotation
} from './types';

export function setAnnotationSession(payload: {
    presenterId: string | null;
    screenShareParticipantId: string | null;
    sessionId: string | null;
}) {
    return {
        type: SET_ANNOTATION_SESSION,
        ...payload
    };
}

export function resetAnnotationSession() {
    return {
        type: RESET_ANNOTATION_SESSION
    };
}

export function setAnnotationToolbarOpen(isOpen: boolean) {
    return {
        type: SET_ANNOTATION_TOOLBAR_OPEN,
        isOpen
    };
}

export function setAnnotationTool(tool: AnnotationTool) {
    return {
        type: SET_ANNOTATION_TOOL,
        tool
    };
}

export function setAnnotationColor(color: string) {
    return {
        type: SET_ANNOTATION_COLOR,
        color
    };
}

export function setAnnotationStrokeWidth(strokeWidth: number) {
    return {
        type: SET_ANNOTATION_STROKE_WIDTH,
        strokeWidth
    };
}

export function setAnnotationFontSize(fontSize: number) {
    return {
        type: SET_ANNOTATION_FONT_SIZE,
        fontSize
    };
}

export function setAnnotationPermissions(
        permissionMode: AnnotationPermissionMode,
        allowedParticipantIds: string[],
        permissionUpdatedAt: number
) {
    return {
        type: SET_ANNOTATION_PERMISSIONS,
        permissionMode,
        allowedParticipantIds,
        permissionUpdatedAt
    };
}

export function addAnnotationItem(item: AnnotationItem) {
    return {
        type: ADD_ANNOTATION_ITEM,
        item
    };
}

export function eraseAnnotationItems(itemIds: string[]) {
    return {
        type: ERASE_ANNOTATION_ITEMS,
        itemIds
    };
}

export function restoreAnnotationItems(items: AnnotationItem[]) {
    return {
        type: RESTORE_ANNOTATION_ITEMS,
        items
    };
}

export function clearAnnotations(scope: 'all' | 'own', authorId?: string) {
    return {
        type: CLEAR_ANNOTATIONS,
        scope,
        authorId
    };
}

export function applySnapshotChunk(items: AnnotationItem[], chunkIndex = 0) {
    return {
        type: APPLY_SNAPSHOT_CHUNK,
        chunkIndex,
        items
    };
}

export function pushAnnotationHistory(entry: AnnotationHistoryEntry) {
    return {
        type: PUSH_ANNOTATION_HISTORY,
        entry
    };
}

export function undoAnnotation() {
    return {
        type: UNDO_ANNOTATION
    };
}

export function redoAnnotation() {
    return {
        type: REDO_ANNOTATION
    };
}

export function updateLaserPointer(payload: {
    color: string;
    name?: string;
    participantId: string;
    updatedAt: number;
    x: number;
    y: number;
}) {
    return {
        type: UPDATE_LASER_POINTER,
        ...payload
    };
}

export function removeLaserPointer(participantId: string) {
    return {
        type: REMOVE_LASER_POINTER,
        participantId
    };
}

export function pruneLaserPointers(now: number) {
    return {
        type: PRUNE_LASER_POINTERS,
        now
    };
}

export function broadcastStrokeStart(payload: {
    color: string;
    points: IAnnotationPoint[];
    sessionId: string;
    strokeId: string;
    tool: 'pen' | 'highlighter';
    width: number;
}) {
    return {
        type: BROADCAST_STROKE_START,
        ...payload
    };
}

export function broadcastStrokeUpdate(payload: {
    points: IAnnotationPoint[];
    sessionId: string;
    strokeId: string;
}) {
    return {
        type: BROADCAST_STROKE_UPDATE,
        ...payload
    };
}

export function broadcastStrokeEnd(item: IStrokeAnnotation) {
    return {
        type: BROADCAST_STROKE_END,
        item
    };
}

export function broadcastItemAdd(item: AnnotationItem) {
    return {
        type: BROADCAST_ITEM_ADD,
        item
    };
}

export function broadcastItemErase(sessionId: string, itemIds: string[], erasedItems: AnnotationItem[]) {
    return {
        type: BROADCAST_ITEM_ERASE,
        sessionId,
        itemIds,
        erasedItems
    };
}

export function broadcastClearAnnotations(scope: 'all' | 'own') {
    return {
        type: BROADCAST_CLEAR_ANNOTATIONS,
        scope
    };
}

export function broadcastLaserMove(x: number, y: number, color: string) {
    return {
        type: BROADCAST_LASER_MOVE,
        x,
        y,
        color
    };
}

export function broadcastLaserHide() {
    return {
        type: BROADCAST_LASER_HIDE
    };
}

export function updateAnnotationPermissionPolicy(
        permissionMode: AnnotationPermissionMode,
        allowedParticipantIds: string[]
) {
    return {
        type: UPDATE_ANNOTATION_PERMISSION_POLICY,
        permissionMode,
        allowedParticipantIds
    };
}

export function requestAnnotationSnapshot() {
    return {
        type: REQUEST_ANNOTATION_SNAPSHOT
    };
}
