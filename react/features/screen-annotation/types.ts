/**
 * Available tools in the screen annotation toolbar.
 */
export type AnnotationTool =
    | 'pointer'
    | 'pen'
    | 'highlighter'
    | 'arrow'
    | 'line'
    | 'rect'
    | 'ellipse'
    | 'text'
    | 'laser'
    | 'eraser';

/**
 * Who is permitted to annotate during an active screen-sharing session.
 */
export type AnnotationPermissionMode =
    | 'disabled'
    | 'presenter_only'
    | 'all_participants'
    | 'moderator_controlled';

/**
 * Normalized coordinate point in [0, 1] space relative to the visible shared video content.
 */
export interface IAnnotationPoint {
    pressure?: number;
    x: number;
    y: number;
}

/**
 * Base metadata shared by all committed annotation items.
 */
export interface IAnnotationItemBase {
    authorId: string;
    authorName?: string;
    color: string;
    createdAt: number;
    id: string;
    sessionId: string;
}

/**
 * Freehand pen or highlighter stroke.
 */
export interface IStrokeAnnotation extends IAnnotationItemBase {
    kind: 'stroke';
    points: IAnnotationPoint[];
    tool: 'pen' | 'highlighter';
    width: number;
}

/**
 * Geometric shape or arrow annotation.
 */
export interface IShapeAnnotation extends IAnnotationItemBase {
    end: IAnnotationPoint;
    kind: 'shape';
    start: IAnnotationPoint;
    tool: 'arrow' | 'line' | 'rect' | 'ellipse';
    width: number;
}

/**
 * Plain-text annotation placed on the shared screen.
 */
export interface ITextAnnotation extends IAnnotationItemBase {
    fontSize: number;
    kind: 'text';
    position: IAnnotationPoint;
    text: string;
}

/**
 * Union of all persisted annotation objects in a session.
 */
export type AnnotationItem = IStrokeAnnotation | IShapeAnnotation | ITextAnnotation;

/**
 * Transient laser pointer state per participant (never persisted to drawing history).
 */
export interface ILaserPointerState {
    color: string;
    name?: string;
    participantId: string;
    updatedAt: number;
    x: number;
    y: number;
}

/**
 * Reversible local history entry for synchronized undo/redo.
 */
export type AnnotationHistoryEntry =
    | {
        items: AnnotationItem[];
        kind: 'add';
    }
    | {
        items: AnnotationItem[];
        kind: 'erase';
    }
    | {
        items: AnnotationItem[];
        kind: 'clear';
    };

/**
 * Active screen-share session descriptor derived from conference state.
 */
export interface IActiveScreenShareInfo {
    isLocal: boolean;
    presenterId: string;
    screenShareParticipantId: string;
    sourceName: string;
}

/**
 * Visible video content rectangle relative to the largeVideoContainer.
 */
export interface IVideoContentRect {
    contentHeight: number;
    contentWidth: number;
    cropX: number;
    cropY: number;
    height: number;
    left: number;
    renderedHeight: number;
    renderedWidth: number;
    top: number;
    width: number;
}

/**
 * Redux state slice for `features/screen-annotation`.
 */
export interface IScreenAnnotationState {
    activeTool: AnnotationTool;
    allowedParticipantIds: string[];
    color: string;
    fontSize: number;
    isToolbarOpen: boolean;
    items: AnnotationItem[];
    laserPointers: Record<string, ILaserPointerState>;
    permissionMode: AnnotationPermissionMode;
    permissionUpdatedAt: number;
    presenterId: string | null;
    redoStack: AnnotationHistoryEntry[];
    screenShareParticipantId: string | null;
    sessionId: string | null;
    strokeWidth: number;
    undoStack: AnnotationHistoryEntry[];
}

/**
 * Real-time endpoint/XMPP message payloads for screen annotation synchronization.
 */
export type ScreenAnnotationWireMessage =
    | {
        namespace: string;
        presenterId: string;
        sessionId: string;
        sourceName: string;
        type: 'session:start';
    }
    | {
        namespace: string;
        sessionId: string;
        type: 'session:stop';
    }
    | {
        color: string;
        namespace: string;
        points: IAnnotationPoint[];
        sessionId: string;
        strokeId: string;
        tool: 'pen' | 'highlighter';
        type: 'stroke:start';
        width: number;
    }
    | {
        namespace: string;
        points: IAnnotationPoint[];
        sessionId: string;
        strokeId: string;
        type: 'stroke:update';
    }
    | {
        item: IStrokeAnnotation;
        namespace: string;
        sessionId: string;
        type: 'stroke:end';
    }
    | {
        item: AnnotationItem;
        namespace: string;
        sessionId: string;
        type: 'item:add';
    }
    | {
        itemIds: string[];
        namespace: string;
        sessionId: string;
        type: 'item:erase';
    }
    | {
        items: AnnotationItem[];
        namespace: string;
        sessionId: string;
        type: 'item:restore';
    }
    | {
        namespace: string;
        scope: 'all' | 'own';
        sessionId: string;
        type: 'annotation:clear';
    }
    | {
        color: string;
        namespace: string;
        sessionId: string;
        type: 'laser:move';
        x: number;
        y: number;
    }
    | {
        namespace: string;
        sessionId: string;
        type: 'laser:hide';
    }
    | {
        allowedParticipantIds: string[];
        namespace: string;
        permissionMode: AnnotationPermissionMode;
        sessionId: string;
        type: 'permission:update';
        updatedAt: number;
    }
    | {
        namespace: string;
        sessionId: string;
        sourceName?: string;
        type: 'snapshot:request';
    }
    | {
        allowedParticipantIds: string[];
        chunkIndex: number;
        items: AnnotationItem[];
        namespace: string;
        permissionMode: AnnotationPermissionMode;
        presenterId: string;
        sessionId: string;
        totalChunks: number;
        type: 'snapshot:sync';
    };
