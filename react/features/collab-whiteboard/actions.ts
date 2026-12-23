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
import {
    CameraViewport,
    CollaboratorPresence,
    ICollabWhiteboardState,
    SaveSyncStatus,
    SerializedWhiteboardDocument,
    WhiteboardComment,
    WhiteboardMember,
    WhiteboardMetadata,
    WhiteboardOperation,
    WhiteboardRole,
    WhiteboardTool
} from './types';

export function setWhiteboardOpen(isOpen: boolean) {
    return { type: WB_SET_OPEN, isOpen };
}

export function setWhiteboardRole(role: WhiteboardRole) {
    return { type: WB_SET_ROLE, role };
}

export function setSharedBoard(payload: {
    boardId: string | null;
    defaultRole?: WhiteboardRole | null;
    shareNonce?: string | null;
    title?: string | null;
}) {
    return { type: WB_SET_SHARED_BOARD, payload };
}

export function setWhiteboardLoading(isLoading: boolean) {
    return { type: WB_SET_LOADING, isLoading };
}

export function setWhiteboardError(error: string | null) {
    return { type: WB_SET_ERROR, error };
}

export function loadWhiteboardSuccess(payload: {
    board: WhiteboardMetadata;
    comments: WhiteboardComment[];
    document: SerializedWhiteboardDocument;
    documentVersion: number;
    members: WhiteboardMember[];
    role: WhiteboardRole;
}) {
    return { type: WB_LOAD_SUCCESS, payload };
}

export function setMeetingBoards(boards: WhiteboardMetadata[]) {
    return { type: WB_SET_MEETING_BOARDS, boards };
}

export function setActiveTool(tool: WhiteboardTool) {
    return { type: WB_SET_TOOL, tool };
}

export function updateToolSettings(settings: Partial<ICollabWhiteboardState['toolSettings']>) {
    return { type: WB_UPDATE_TOOL_SETTINGS, settings };
}

export function setCameraViewport(camera: CameraViewport) {
    return { type: WB_SET_CAMERA, camera };
}

export function setSelection(selectedIds: string[]) {
    return { type: WB_SET_SELECTION, selectedIds };
}

export function applyLocalOperations(
        operations: WhiteboardOperation[],
        inverseOperations: WhiteboardOperation[],
        recordHistory = true
) {
    return {
        type: WB_APPLY_LOCAL_OPS,
        operations,
        inverseOperations,
        recordHistory
    };
}

export function applyRemoteOperations(operations: WhiteboardOperation[], documentVersion?: number) {
    return {
        type: WB_APPLY_REMOTE_OPS,
        operations,
        documentVersion
    };
}

export function undoWhiteboard(actorId?: string, ops?: WhiteboardOperation[]) {
    return { type: WB_UNDO, actorId, ops };
}

export function redoWhiteboard(actorId?: string, ops?: WhiteboardOperation[]) {
    return { type: WB_REDO, actorId, ops };
}

export function setSaveStatus(saveStatus: SaveSyncStatus) {
    return { type: WB_SET_SAVE_STATUS, saveStatus };
}

export function setDocumentVersion(documentVersion: number) {
    return { type: WB_SET_DOC_VERSION, documentVersion };
}

export function updateBoardMeta(board: Partial<WhiteboardMetadata>) {
    return { type: WB_UPDATE_BOARD_META, board };
}

export function setCollaborators(collaborators: CollaboratorPresence[]) {
    return { type: WB_SET_COLLABORATORS, collaborators };
}

export function updateRemoteCursor(presence: CollaboratorPresence) {
    return { type: WB_UPDATE_CURSOR, presence };
}

export function setBoardMembers(members: WhiteboardMember[]) {
    return { type: WB_SET_MEMBERS, members };
}

export function upsertComment(comment: WhiteboardComment) {
    return { type: WB_UPSERT_COMMENT, comment };
}

export function removeComment(commentId: string) {
    return { type: WB_DELETE_COMMENT, commentId };
}

export function setComments(comments: WhiteboardComment[]) {
    return { type: WB_SET_COMMENTS, comments };
}

export function resetCollabWhiteboard() {
    return { type: WB_RESET };
}
