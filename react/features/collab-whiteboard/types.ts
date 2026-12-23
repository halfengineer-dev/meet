export type WhiteboardObjectType =
    | 'pen'
    | 'highlighter'
    | 'rect'
    | 'rounded_rect'
    | 'circle'
    | 'ellipse'
    | 'triangle'
    | 'diamond'
    | 'polygon'
    | 'line'
    | 'arrow'
    | 'double_arrow'
    | 'text'
    | 'sticky'
    | 'diagram_node'
    | 'connector'
    | 'mindmap_node'
    | 'table'
    | 'kanban'
    | 'timeline'
    | 'frame';

export type WhiteboardTool =
    | 'select'
    | 'hand'
    | 'sticky'
    | 'pen'
    | 'highlighter'
    | 'eraser'
    | 'rect'
    | 'rounded_rect'
    | 'circle'
    | 'ellipse'
    | 'triangle'
    | 'diamond'
    | 'polygon'
    | 'line'
    | 'arrow'
    | 'double_arrow'
    | 'text'
    | 'connector'
    | 'diagram_node'
    | 'mindmap_node'
    | 'table'
    | 'kanban'
    | 'timeline'
    | 'comment';

export type WhiteboardRole = 'owner' | 'editor' | 'commenter' | 'viewer';
export type WhiteboardAccessMode = 'private' | 'invited' | 'meeting' | 'link';
export type SaveSyncStatus = 'saved' | 'saving' | 'syncing' | 'offline' | 'error';

export type HlcStamp = {
    actor: string;
    ts: number;
};

export type WhiteboardPoint = {
    pressure?: number;
    x: number;
    y: number;
};

export type WhiteboardObjectStyle = {
    cornerRadius?: number;
    fill?: string;
    fontSize?: number;
    fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold';
    opacity?: number;
    sides?: number;
    stroke?: string;
    strokeStyle?: 'solid' | 'dashed' | 'dotted';
    strokeWidth?: number;
    textAlign?: 'left' | 'center' | 'right';
    textColor?: string;
};

export type WhiteboardObject = {
    _fieldClocks?: Record<string, HlcStamp>;
    _hlc: HlcStamp;
    createdAt: number;
    createdBy: string;
    createdByName?: string;
    data?: Record<string, any>;
    deletedAt?: number | null;
    groupId?: string | null;
    height: number;
    id: string;
    locked?: boolean;
    points?: WhiteboardPoint[];
    rotation?: number;
    style?: WhiteboardObjectStyle;
    text?: string;
    type: WhiteboardObjectType;
    updatedAt: number;
    updatedBy: string;
    width: number;
    x: number;
    y: number;
    zIndex?: number;
};

export type SerializedWhiteboardDocument = {
    backgroundColor?: string;
    gridMode?: 'dots' | 'lines' | 'none';
    objects: Record<string, WhiteboardObject>;
    schemaVersion: 1;
    snapToGrid?: boolean;
};

export type WhiteboardOpType =
    | 'upsert_object'
    | 'patch_object'
    | 'patch_nested'
    | 'delete_object'
    | 'restore_object'
    | 'board_settings';

export type WhiteboardOperation = {
    fields?: Partial<WhiteboardObject>;
    hlc: HlcStamp;
    nestedKey?: string;
    nestedMapField?: string;
    nestedValue?: any;
    object?: WhiteboardObject;
    objectId?: string;
    opId: string;
    settings?: {
        backgroundColor?: string;
        gridMode?: 'dots' | 'lines' | 'none';
        snapToGrid?: boolean;
    };
    type: WhiteboardOpType;
};

export type WhiteboardMetadata = {
    accessMode: WhiteboardAccessMode;
    createdAt: string;
    defaultRole: 'editor' | 'commenter' | 'viewer';
    deletedAt?: string | null;
    id: string;
    lastEditedBy?: string | null;
    meetingId?: string | null;
    objectCount: number;
    ownerId: string;
    role?: WhiteboardRole;
    roomId?: string | null;
    shareToken?: string;
    templateId?: string | null;
    title: string;
    updatedAt: string;
};

export type WhiteboardMember = {
    email: string | null;
    id: string;
    joinedAt: string;
    name: string | null;
    role: WhiteboardRole;
    userId: string;
};

export type WhiteboardComment = {
    authorId: string;
    authorName: string;
    body: string;
    createdAt: string;
    id: string;
    objectId?: string | null;
    parentId?: string | null;
    reactions: Record<string, string[]>;
    resolved: boolean;
    updatedAt: string;
    x: number;
    y: number;
};

export type CollaboratorPresence = {
    activity?: string | null;
    color: string;
    cursor?: { x: number; y: number; } | null;
    name: string;
    role: string;
    selectedIds?: string[];
    socketId: string;
    userId: string;
};

export type CameraViewport = {
    x: number;
    y: number;
    zoom: number;
};

export type UndoEntry = {
    forwardOps: WhiteboardOperation[];
    inverseOps: WhiteboardOperation[];
};

export interface ICollabWhiteboardState {
    activeBoard: WhiteboardMetadata | null;
    activeTool: WhiteboardTool;
    camera: CameraViewport;
    collaborators: CollaboratorPresence[];
    comments: WhiteboardComment[];
    document: SerializedWhiteboardDocument;
    documentVersion: number;
    error: string | null;
    isLoading: boolean;
    isOpen: boolean;
    meetingBoards: WhiteboardMetadata[];
    members: WhiteboardMember[];
    redoStack: UndoEntry[];
    role: WhiteboardRole;
    saveStatus: SaveSyncStatus;
    selectedIds: string[];
    sharedBoardDefaultRole: WhiteboardRole | null;
    sharedBoardId: string | null;
    sharedBoardNonce: string | null;
    sharedBoardTitle: string | null;
    toolSettings: {
        fillColor: string;
        fontSize: number;
        fontWeight: 'normal' | 'medium' | 'semibold' | 'bold';
        highlighterOpacity: number;
        highlighterWidth: number;
        stickyColor: string;
        strokeColor: string;
        strokeStyle: 'solid' | 'dashed' | 'dotted';
        strokeWidth: number;
    };
    undoStack: UndoEntry[];
}
