/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import {
    ArrowUpRight,
    Columns3,
    Eraser,
    FileText,
    GanttChart,
    Grid,
    Hand,
    HelpCircle,
    Highlighter,
    Maximize2,
    MessageSquare,
    MoreHorizontal,
    MousePointer2,
    Network,
    PenTool,
    Plus,
    Redo2,
    Shapes,
    Share2,
    StickyNote,
    Table2,
    Type,
    Undo2,
    ZoomIn,
    ZoomOut
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { v4 as uuidv4 } from 'uuid';

import { IReduxState } from '../../app/types';
import { getAccessToken } from '../../auth/functions';
import {
    setActiveTool,
    setCameraViewport,
    setSelection,
    updateBoardMeta,
    updateToolSettings
} from '../actions';
import { whiteboardApiClient } from '../api';
import {
    HIGHLIGHTER_WIDTHS,
    KEYBOARD_SHORTCUTS,
    MAX_ZOOM,
    MIN_ZOOM,
    STICKY_PALETTE,
    STROKE_PALETTE,
    STROKE_WIDTHS,
    ZOOM_STEP
} from '../constants';
import { nextHlc } from '../crdt';
import { canEditWhiteboard } from '../functions';
import { WhiteboardMetadata, WhiteboardObject, WhiteboardOperation, WhiteboardTool } from '../types';
import { useWhiteboardSession } from '../useWhiteboardSession';

import { AddCreateMenu } from './AddCreateMenu';
import { CommentsDrawer } from './CommentsDrawer';
import { InfiniteCanvas } from './InfiniteCanvas';
import { ShareBoardModal } from './ShareBoardModal';
import { TemplateGalleryModal } from './TemplateGalleryModal';

interface IWhiteboardWorkspaceProps {
    boardId: string | null;
    inMeeting?: boolean;
    meetingTitle?: string;
    onBackToDashboard?: () => void;
    onCloseMeetingWhiteboard?: () => void;
    onCreateNewBoard?: () => void;
    onSwitchBoard?: (nextBoardId: string) => void;
    onToggleCollaboration?: (allowEveryone: boolean) => void;
    shareToken?: string | null;
}

export const WhiteboardWorkspace: React.FC<IWhiteboardWorkspaceProps> = ({
    boardId,
    inMeeting = false,
    meetingTitle,
    onBackToDashboard,
    onCloseMeetingWhiteboard,
    onCreateNewBoard,
    onSwitchBoard,
    onToggleCollaboration,
    shareToken = null
}) => {
    const dispatch = useDispatch();
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));
    const wbState = useSelector((state: IReduxState) => (state as any)['features/collab-whiteboard']);
    const {
        activeBoard,
        activeTool,
        camera,
        collaborators,
        comments,
        document: doc,
        error,
        isLoading,
        meetingBoards,
        members,
        redoStack,
        role,
        saveStatus,
        selectedIds,
        toolSettings,
        undoStack
    } = wbState;

    const canEdit = canEditWhiteboard(role);

    const {
        actorId,
        actorName,
        commitOperations,
        deleteComment,
        flushPendingOperations,
        handleRedo,
        handleUndo,
        insertTemplate,
        reactToComment,
        reloadBoard,
        resolveComment,
        sendCursorUpdate,
        submitComment
    } = useWhiteboardSession({ boardId, inMeeting, shareToken });

    const [ renamingTitle, setRenamingTitle ] = useState(false);
    const [ titleDraft, setTitleDraft ] = useState('');
    const [ showAddMenu, setShowAddMenu ] = useState(false);
    const [ showShapesMenu, setShowShapesMenu ] = useState(false);
    const [ showPenMenu, setShowPenMenu ] = useState(false);
    const [ showStickyMenu, setShowStickyMenu ] = useState(false);
    const [ showMoreTools, setShowMoreTools ] = useState(false);
    const [ showBoardMenu, setShowBoardMenu ] = useState(false);
    const [ showCanvasOptions, setShowCanvasOptions ] = useState(false);
    const [ showShareModal, setShowShareModal ] = useState(false);
    const [ showTemplatesModal, setShowTemplatesModal ] = useState(false);
    const [ showHelpModal, setShowHelpModal ] = useState(false);
    const [ commentsDrawer, setCommentsDrawer ] = useState<{
        coords: { x: number; y: number; } | null;
        objectId: string | null;
        open: boolean;
    }>({ open: false, objectId: null, coords: null });

    const closeAllPopovers = useCallback(() => {
        setShowAddMenu(false);
        setShowShapesMenu(false);
        setShowPenMenu(false);
        setShowStickyMenu(false);
        setShowMoreTools(false);
        setShowBoardMenu(false);
        setShowCanvasOptions(false);
    }, []);

    // Keyboard shortcuts (Section 20)
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
                return;
            }
            const mod = e.metaKey || e.ctrlKey;
            const key = e.key.toLowerCase();

            if (mod && key === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();

                return;
            }
            if ((mod && e.shiftKey && key === 'z') || (mod && key === 'y')) {
                e.preventDefault();
                handleRedo();

                return;
            }
            if (mod && key === 'a') {
                e.preventDefault();
                const allIds = Object.values(doc.objects || {})
                    .filter((o: any) => !o.deletedAt)
                    .map((o: any) => o.id);

                dispatch(setSelection(allIds));

                return;
            }
            if (mod && key === 'd' && canEdit && selectedIds.length > 0) {
                e.preventDefault();
                const ops: WhiteboardOperation[] = [];
                const newIds: string[] = [];

                for (const id of selectedIds) {
                    const obj = doc.objects[id] as WhiteboardObject | undefined;

                    if (!obj || obj.deletedAt) continue;
                    const hlc = nextHlc(actorId);
                    const newId = uuidv4();

                    newIds.push(newId);
                    ops.push({
                        opId: uuidv4(),
                        type: 'upsert_object',
                        objectId: newId,
                        object: {
                            ...obj,
                            id: newId,
                            x: obj.x + 28,
                            y: obj.y + 28,
                            createdBy: actorId,
                            createdByName: actorName,
                            updatedBy: actorId,
                            createdAt: hlc.ts,
                            updatedAt: hlc.ts,
                            _hlc: hlc
                        },
                        hlc
                    });
                }
                if (ops.length) {
                    commitOperations(ops, true);
                    dispatch(setSelection(newIds));
                }

                return;
            }
            if ((e.key === 'Delete' || e.key === 'Backspace') && canEdit && selectedIds.length > 0) {
                e.preventDefault();
                const ops: WhiteboardOperation[] = selectedIds.map((id: string) => ({
                    opId: uuidv4(),
                    type: 'delete_object',
                    objectId: id,
                    hlc: nextHlc(actorId)
                }));

                commitOperations(ops, true);
                dispatch(setSelection([]));

                return;
            }
            if (e.key === 'Escape') {
                closeAllPopovers();
                dispatch(setSelection([]));
                dispatch(setActiveTool('select'));

                return;
            }

            if (mod) return;
            const shortcutMap: Record<string, WhiteboardTool> = {
                v: 'select',
                h: 'hand',
                p: 'pen',
                t: 'text',
                n: 'sticky',
                r: 'rect',
                e: 'eraser'
            };

            if (shortcutMap[key]) {
                e.preventDefault();
                dispatch(setActiveTool(shortcutMap[key]));
            }
        };

        window.addEventListener('keydown', onKeyDown);

        return () => window.removeEventListener('keydown', onKeyDown);
    }, [ actorId, actorName, canEdit, closeAllPopovers, commitOperations, dispatch, doc.objects, handleRedo, handleUndo, selectedIds ]);

    const handleRenameSave = async () => {
        setRenamingTitle(false);
        const clean = titleDraft.trim();

        if (!clean || !activeBoard || clean === activeBoard.title || !accessToken) return;
        dispatch(updateBoardMeta({ title: clean }));
        try {
            await whiteboardApiClient.updateBoard(accessToken, activeBoard.id, { title: clean });
        } catch {
            // Ignore transient
        }
    };

    const handleDuplicateBoard = async () => {
        if (!activeBoard || !accessToken) return;
        setShowBoardMenu(false);
        const res = await whiteboardApiClient.duplicateBoard(accessToken, activeBoard.id);

        if (onSwitchBoard) {
            onSwitchBoard(res.whiteboard.id);
        } else {
            window.location.href = `/whiteboard/${res.whiteboard.id}`;
        }
    };

    const handleExportJson = () => {
        setShowBoardMenu(false);
        const blob = new Blob([ JSON.stringify({ board: activeBoard, document: doc }, null, 2) ], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');

        a.href = url;
        a.download = `${(activeBoard?.title || 'faceonn-whiteboard').replace(/\s+/g, '-').toLowerCase()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleZoomBy = (delta: number) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((camera.zoom + delta).toFixed(2))));

        dispatch(setCameraViewport({ ...camera, zoom: nextZoom }));
    };

    const handleFitToScreen = () => {
        const items = Object.values(doc.objects || {}).filter((o: any) => !o.deletedAt && o.type !== 'connector') as WhiteboardObject[];

        if (items.length === 0) {
            dispatch(setCameraViewport({ x: 0, y: 0, zoom: 1 }));

            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const o of items) {
            minX = Math.min(minX, o.x);
            minY = Math.min(minY, o.y);
            maxX = Math.max(maxX, o.x + o.width);
            maxY = Math.max(maxY, o.y + o.height);
        }
        const vw = window.innerWidth - 120;
        const vh = window.innerHeight - 140;
        const contentW = Math.max(100, maxX - minX);
        const contentH = Math.max(100, maxY - minY);
        const zoom = Math.max(MIN_ZOOM, Math.min(1.5, Math.min(vw / contentW, vh / contentH) * 0.85));

        dispatch(setCameraViewport({
            x: (window.innerWidth - contentW * zoom) / 2 - minX * zoom,
            y: (window.innerHeight - contentH * zoom) / 2 - minY * zoom,
            zoom
        }));
    };

    const selectTool = (tool: WhiteboardTool) => {
        closeAllPopovers();
        dispatch(setActiveTool(tool));
    };

    const saveStatusLabel = saveStatus === 'saving'
        ? 'Saving...'
        : saveStatus === 'syncing'
            ? 'Syncing changes'
            : saveStatus === 'offline'
                ? 'Offline'
                : saveStatus === 'error'
                    ? 'Sync error'
                    : 'Saved';

    const openCommentsCount = comments.filter((c: any) => !c.parentId && !c.resolved).length;

    if (isLoading) {
        return (
            <div className = 'wb-workspace-root'>
                <div className = 'wb-skeleton-topbar' />
                <div className = 'wb-skeleton-body'>
                    <div className = 'wb-skeleton-toolbar' />
                    <div className = 'wb-skeleton-canvas'>
                        <div className = 'wb-skeleton-spinner' />
                        <span>Loading Faceonn Whiteboard...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (error && !activeBoard) {
        return (
            <div className = 'wb-workspace-root wb-error-screen'>
                <div className = 'wb-error-card'>
                    <h3>Unable to open whiteboard</h3>
                    <p>{error}</p>
                    <div className = 'wb-error-actions'>
                        <button
                            onClick = { reloadBoard }
                            type = 'button'>Retry</button>
                        {onBackToDashboard && (
                            <button
                                className = 'secondary'
                                onClick = { onBackToDashboard }
                                type = 'button'>
                                Back to Dashboard
                            </button>
                        )}
                        {onCloseMeetingWhiteboard && (
                            <button
                                className = 'secondary'
                                onClick = { onCloseMeetingWhiteboard }
                                type = 'button'>
                                Return to Meeting
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            className = 'wb-workspace-root'
            onClick = { closeAllPopovers }>
            {/* 1. TOP NAVIGATION BAR */}
            <header
                className = 'wb-topbar'
                onClick = { e => e.stopPropagation() }>
                <div className = 'wb-topbar-left'>
                    <button
                        className = 'wb-brand-pill'
                        onClick = { onBackToDashboard || onCloseMeetingWhiteboard }
                        title = { inMeeting ? 'Return to Meeting' : 'Back to Dashboard' }
                        type = 'button'>
                        <span className = 'wb-brand-dot' />
                        <span>Faceonn</span>
                    </button>

                    <div className = 'wb-board-menu-wrap'>
                        <button
                            className = 'wb-icon-btn'
                            onClick = { () => setShowBoardMenu(!showBoardMenu) }
                            title = 'Board menu'
                            type = 'button'>
                            <MoreHorizontal size = { 18 } />
                        </button>
                        {showBoardMenu && (
                            <div className = 'wb-dropdown-menu'>
                                {onCreateNewBoard && (
                                    <button
                                        onClick = { () => {
                                            setShowBoardMenu(false);
                                            onCreateNewBoard();
                                        } }
                                        type = 'button'>New Whiteboard</button>
                                )}
                                <button
                                    onClick = { () => {
                                        setShowBoardMenu(false);
                                        setShowTemplatesModal(true);
                                    } }
                                    type = 'button'>Insert Template...</button>
                                <button
                                    onClick = { handleDuplicateBoard }
                                    type = 'button'>Duplicate Board</button>
                                <button
                                    onClick = { handleExportJson }
                                    type = 'button'>Export JSON Backup</button>
                                {onBackToDashboard && (
                                    <button
                                        onClick = { onBackToDashboard }
                                        type = 'button'>Back to All Boards</button>
                                )}
                            </div>
                        )}
                    </div>

                    {renamingTitle && canEdit ? (
                        <input
                            autoFocus = { true }
                            className = 'wb-title-input'
                            onBlur = { handleRenameSave }
                            onChange = { e => setTitleDraft(e.target.value) }
                            onKeyDown = { e => {
                                if (e.key === 'Enter') handleRenameSave();
                                if (e.key === 'Escape') setRenamingTitle(false);
                            } }
                            value = { titleDraft } />
                    ) : (
                        <button
                            className = 'wb-title-btn'
                            onClick = { () => {
                                if (!canEdit) return;
                                setTitleDraft(activeBoard?.title || 'Untitled Whiteboard');
                                setRenamingTitle(true);
                            } }
                            title = { canEdit ? 'Click to rename board' : activeBoard?.title }
                            type = 'button'>
                            <span>{activeBoard?.title || 'Product Brainstorming — Faceonn'}</span>
                        </button>
                    )}

                    <span className = { `wb-sync-pill status-${saveStatus}` }>
                        <span className = 'wb-sync-dot' />
                        <span>{saveStatusLabel}</span>
                        {(saveStatus === 'error' || saveStatus === 'offline') && (
                            <button
                                className = 'wb-retry-btn'
                                onClick = { () => flushPendingOperations() }
                                type = 'button'>
                                Retry
                            </button>
                        )}
                    </span>

                    <span
                        className = 'wb-role-badge'
                        title = { `Your access level: ${role}` }>
                        {role}
                    </span>
                </div>

                {inMeeting && (
                    <div className = 'wb-topbar-center'>
                        <span className = 'wb-meeting-banner'>
                            {meetingTitle || 'Meeting'} is collaborating on Whiteboard
                        </span>
                        {meetingBoards.length > 1 && onSwitchBoard && (
                            <select
                                aria-label = 'Switch meeting whiteboard'
                                className = 'wb-board-switcher'
                                onChange = { e => onSwitchBoard(e.target.value) }
                                value = { activeBoard?.id || '' }>
                                {meetingBoards.map((b: WhiteboardMetadata) => (
                                    <option
                                        key = { b.id }
                                        value = { b.id }>{b.title}</option>
                                ))}
                            </select>
                        )}
                    </div>
                )}

                <div className = 'wb-topbar-right'>
                    {/* Active Collaborator Avatars */}
                    <div
                        className = 'wb-avatars-stack'
                        title = { `${Math.max(1, collaborators.length)} active collaborator(s)` }>
                        {collaborators.slice(0, 5).map((c: any) => (
                            <span
                                className = 'wb-avatar-circle'
                                key = { c.socketId || c.userId }
                                style = {{ backgroundColor: c.color || '#2563eb' }}
                                title = { `${c.name} (${c.role})` }>
                                {(c.name || 'U').slice(0, 2).toUpperCase()}
                            </span>
                        ))}
                        {collaborators.length > 5 && (
                            <span className = 'wb-avatar-more'>+{collaborators.length - 5}</span>
                        )}
                    </div>

                    {inMeeting && role === 'owner' && onToggleCollaboration && (
                        <button
                            className = { `wb-top-action-btn ${activeBoard?.defaultRole === 'editor' ? 'active' : ''}` }
                            data-testid = 'wb-collab-mode-toggle'
                            onClick = { () => onToggleCollaboration(activeBoard?.defaultRole !== 'editor') }
                            title = { activeBoard?.defaultRole === 'editor'
                                ? 'Everyone can edit — click to lock to Presenter Only'
                                : 'Only you can edit — click to allow everyone to collaborate' }
                            type = 'button'>
                            <span>{activeBoard?.defaultRole === 'editor' ? '🔓 Everyone Can Edit' : '🔒 Only Me'}</span>
                        </button>
                    )}

                    {inMeeting && role !== 'owner' && (
                        <span
                            className = 'wb-role-badge'
                            data-testid = 'wb-participant-role-badge'>
                            {canEdit ? '✏️ Can Edit' : '👀 View Only'}
                        </span>
                    )}

                    <button
                        className = { `wb-top-action-btn ${commentsDrawer.open ? 'active' : ''}` }
                        onClick = { () => setCommentsDrawer(prev => ({ ...prev, open: !prev.open, objectId: null })) }
                        title = 'Comments'
                        type = 'button'>
                        <MessageSquare size = { 16 } />
                        <span>{openCommentsCount > 0 ? openCommentsCount : 'Comments'}</span>
                    </button>

                    <button
                        className = 'wb-share-btn'
                        onClick = { () => setShowShareModal(true) }
                        type = 'button'>
                        <Share2 size = { 15 } />
                        <span>Share</span>
                    </button>

                    {inMeeting && onCloseMeetingWhiteboard && (
                        <button
                            className = 'wb-return-meeting-btn'
                            onClick = { onCloseMeetingWhiteboard }
                            type = 'button'>
                            Return to Meeting
                        </button>
                    )}
                </div>
            </header>

            {error && (
                <div className = 'wb-inline-error-banner'>
                    <span>{error}</span>
                    <button
                        onClick = { () => flushPendingOperations() }
                        type = 'button'>Retry Sync</button>
                </div>
            )}

            {/* 2. LEFT VERTICAL FLOATING TOOLBAR */}
            <aside
                className = 'wb-left-toolbar'
                onClick = { e => e.stopPropagation() }>
                <div className = 'wb-tool-wrap'>
                    <button
                        className = 'wb-tool-btn wb-tool-plus'
                        disabled = { !canEdit }
                        onClick = { () => {
                            const next = !showAddMenu;

                            closeAllPopovers();
                            setShowAddMenu(next);
                        } }
                        title = 'Add / Create'
                        type = 'button'>
                        <Plus size = { 19 } />
                    </button>
                    {showAddMenu && (
                        <AddCreateMenu
                            onClose = { () => setShowAddMenu(false) }
                            onInsertTemplate = { tplId => insertTemplate(tplId) }
                            onOpenTemplateGallery = { () => setShowTemplatesModal(true) }
                            onSelectTool = { selectTool } />
                    )}
                </div>

                <button
                    className = { `wb-tool-btn ${activeTool === 'select' ? 'active' : ''}` }
                    onClick = { () => selectTool('select') }
                    title = 'Select (V)'
                    type = 'button'>
                    <MousePointer2 size = { 18 } />
                </button>

                <button
                    className = { `wb-tool-btn ${activeTool === 'hand' ? 'active' : ''}` }
                    onClick = { () => selectTool('hand') }
                    title = 'Hand / Pan (H)'
                    type = 'button'>
                    <Hand size = { 18 } />
                </button>

                <div className = 'wb-tool-divider' />

                <div className = 'wb-tool-wrap'>
                    <button
                        className = { `wb-tool-btn ${activeTool === 'sticky' ? 'active' : ''}` }
                        disabled = { !canEdit }
                        onClick = { () => {
                            if (activeTool === 'sticky') {
                                setShowStickyMenu(!showStickyMenu);
                            } else {
                                selectTool('sticky');
                                setShowStickyMenu(true);
                            }
                        } }
                        title = 'Sticky Note (N)'
                        type = 'button'>
                        <StickyNote size = { 18 } />
                    </button>
                    {showStickyMenu && (
                        <div className = 'wb-tool-popover'>
                            <div className = 'wb-popover-label'>Sticky Color</div>
                            <div className = 'wb-popover-swatches'>
                                {STICKY_PALETTE.map(p => (
                                    <button
                                        className = { `wb-swatch-btn ${toolSettings.stickyColor === p.fill ? 'active' : ''}` }
                                        key = { p.name }
                                        onClick = { () => {
                                            dispatch(updateToolSettings({ stickyColor: p.fill }));
                                            setShowStickyMenu(false);
                                        } }
                                        style = {{ backgroundColor: p.fill, borderColor: p.border }}
                                        title = { p.name }
                                        type = 'button' />
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className = 'wb-tool-wrap'>
                    <button
                        className = { `wb-tool-btn ${activeTool === 'pen' ? 'active' : ''}` }
                        disabled = { !canEdit }
                        onClick = { () => {
                            if (activeTool === 'pen') {
                                setShowPenMenu(!showPenMenu);
                            } else {
                                selectTool('pen');
                                setShowPenMenu(true);
                            }
                        } }
                        title = 'Pen (P)'
                        type = 'button'>
                        <PenTool size = { 18 } />
                    </button>
                    {showPenMenu && (
                        <div className = 'wb-tool-popover'>
                            <div className = 'wb-popover-label'>Pen Color</div>
                            <div className = 'wb-popover-swatches'>
                                {STROKE_PALETTE.slice(0, 8).map(c => (
                                    <button
                                        className = { `wb-swatch-btn ${toolSettings.strokeColor === c ? 'active' : ''}` }
                                        key = { c }
                                        onClick = { () => dispatch(updateToolSettings({ strokeColor: c })) }
                                        style = {{ backgroundColor: c }}
                                        type = 'button' />
                                ))}
                            </div>
                            <div className = 'wb-popover-label'>Thickness</div>
                            <div className = 'wb-popover-widths'>
                                {STROKE_WIDTHS.map(w => (
                                    <button
                                        className = { toolSettings.strokeWidth === w ? 'active' : '' }
                                        key = { w }
                                        onClick = { () => dispatch(updateToolSettings({ strokeWidth: w })) }
                                        type = 'button'>
                                        {w}px
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className = 'wb-tool-wrap'>
                    <button
                        className = { `wb-tool-btn ${activeTool === 'highlighter' ? 'active' : ''}` }
                        disabled = { !canEdit }
                        onClick = { () => selectTool('highlighter') }
                        title = 'Highlighter'
                        type = 'button'>
                        <Highlighter size = { 18 } />
                    </button>
                    {activeTool === 'highlighter' && (
                        <div className = 'wb-tool-popover'>
                            <div className = 'wb-popover-label'>Highlighter Width</div>
                            <div className = 'wb-popover-widths'>
                                {HIGHLIGHTER_WIDTHS.map(w => (
                                    <button
                                        className = { toolSettings.highlighterWidth === w ? 'active' : '' }
                                        key = { w }
                                        onClick = { () => dispatch(updateToolSettings({ highlighterWidth: w })) }
                                        type = 'button'>
                                        {w}px
                                    </button>
                                ))}
                            </div>
                            <div className = 'wb-popover-label'>Opacity</div>
                            <div className = 'wb-popover-widths'>
                                {[ 0.25, 0.4, 0.6 ].map(op => (
                                    <button
                                        className = { toolSettings.highlighterOpacity === op ? 'active' : '' }
                                        key = { op }
                                        onClick = { () => dispatch(updateToolSettings({ highlighterOpacity: op })) }
                                        type = 'button'>
                                        {Math.round(op * 100)}%
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <button
                    className = { `wb-tool-btn ${activeTool === 'eraser' ? 'active' : ''}` }
                    disabled = { !canEdit }
                    onClick = { () => selectTool('eraser') }
                    title = 'Eraser (E)'
                    type = 'button'>
                    <Eraser size = { 18 } />
                </button>

                <div className = 'wb-tool-wrap'>
                    <button
                        className = { `wb-tool-btn ${[ 'rect', 'rounded_rect', 'circle', 'ellipse', 'triangle', 'diamond', 'polygon', 'line', 'arrow', 'double_arrow', 'diagram_node' ].includes(activeTool) ? 'active' : ''}` }
                        disabled = { !canEdit }
                        onClick = { () => {
                            const next = !showShapesMenu;

                            closeAllPopovers();
                            setShowShapesMenu(next);
                        } }
                        title = 'Shapes (R)'
                        type = 'button'>
                        <Shapes size = { 18 } />
                    </button>
                    {showShapesMenu && (
                        <div className = 'wb-tool-popover wb-shapes-popover'>
                            <div className = 'wb-popover-label'>Basic Shapes</div>
                            <div className = 'wb-shapes-grid'>
                                {[
                                    { id: 'rect', label: 'Rectangle' },
                                    { id: 'rounded_rect', label: 'Rounded' },
                                    { id: 'circle', label: 'Circle' },
                                    { id: 'ellipse', label: 'Ellipse' },
                                    { id: 'triangle', label: 'Triangle' },
                                    { id: 'diamond', label: 'Diamond' },
                                    { id: 'polygon', label: 'Polygon' },
                                    { id: 'line', label: 'Line' },
                                    { id: 'arrow', label: 'Arrow' },
                                    { id: 'double_arrow', label: 'Double Arrow' },
                                    { id: 'diagram_node', label: 'Flow Node' }
                                ].map(s => (
                                    <button
                                        className = { activeTool === s.id ? 'active' : '' }
                                        key = { s.id }
                                        onClick = { () => selectTool(s.id as WhiteboardTool) }
                                        type = 'button'>
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <button
                    className = { `wb-tool-btn ${activeTool === 'text' ? 'active' : ''}` }
                    disabled = { !canEdit }
                    onClick = { () => selectTool('text') }
                    title = 'Text (T)'
                    type = 'button'>
                    <Type size = { 18 } />
                </button>

                <button
                    className = { `wb-tool-btn ${activeTool === 'connector' ? 'active' : ''}` }
                    disabled = { !canEdit }
                    onClick = { () => selectTool('connector') }
                    title = 'Connector / Arrow'
                    type = 'button'>
                    <ArrowUpRight size = { 18 } />
                </button>

                <div className = 'wb-tool-wrap'>
                    <button
                        className = { `wb-tool-btn ${[ 'mindmap_node', 'table', 'kanban', 'timeline', 'comment' ].includes(activeTool) ? 'active' : ''}` }
                        onClick = { () => {
                            const next = !showMoreTools;

                            closeAllPopovers();
                            setShowMoreTools(next);
                        } }
                        title = 'More Tools'
                        type = 'button'>
                        <MoreHorizontal size = { 18 } />
                    </button>
                    {showMoreTools && (
                        <div className = 'wb-tool-popover wb-more-popover'>
                            <button
                                onClick = { () => selectTool('mindmap_node') }
                                type = 'button'>
                                <Network size = { 15 } /> Mind Map
                            </button>
                            <button
                                onClick = { () => selectTool('table') }
                                type = 'button'>
                                <Table2 size = { 15 } /> Data Table
                            </button>
                            <button
                                onClick = { () => selectTool('kanban') }
                                type = 'button'>
                                <Columns3 size = { 15 } /> Kanban Board
                            </button>
                            <button
                                onClick = { () => selectTool('timeline') }
                                type = 'button'>
                                <GanttChart size = { 15 } /> Timeline
                            </button>
                            <button
                                onClick = { () => selectTool('comment') }
                                type = 'button'>
                                <MessageSquare size = { 15 } /> Place Comment
                            </button>
                            <button
                                onClick = { () => {
                                    setShowMoreTools(false);
                                    setShowTemplatesModal(true);
                                } }
                                type = 'button'>
                                <FileText size = { 15 } /> Template Gallery
                            </button>
                        </div>
                    )}
                </div>
            </aside>

            {/* 3. INFINITE CANVAS */}
            <InfiniteCanvas
                actorId = { actorId }
                actorName = { actorName }
                onCommitOps = { commitOperations }
                onOpenComments = { (objId, coords) => setCommentsDrawer({
                    open: true,
                    objectId: objId || null,
                    coords: coords || null
                }) }
                onOpenTemplates = { () => setShowTemplatesModal(true) }
                onSendCursor = { sendCursorUpdate } />

            {/* 4. BOTTOM-LEFT CONTROLS */}
            <div
                className = 'wb-bottom-left'
                onClick = { e => e.stopPropagation() }>
                <button
                    className = 'wb-ctrl-btn'
                    disabled = { !canEdit || undoStack.length === 0 }
                    onClick = { handleUndo }
                    title = 'Undo (Ctrl/Cmd+Z)'
                    type = 'button'>
                    <Undo2 size = { 16 } />
                </button>
                <button
                    className = 'wb-ctrl-btn'
                    disabled = { !canEdit || redoStack.length === 0 }
                    onClick = { handleRedo }
                    title = 'Redo (Ctrl/Cmd+Shift+Z)'
                    type = 'button'>
                    <Redo2 size = { 16 } />
                </button>
                <div className = 'wb-tool-wrap'>
                    <button
                        className = 'wb-ctrl-btn'
                        onClick = { () => setShowCanvasOptions(!showCanvasOptions) }
                        title = 'Canvas options'
                        type = 'button'>
                        <Grid size = { 16 } />
                    </button>
                    {showCanvasOptions && (
                        <div className = 'wb-canvas-options-popover'>
                            <div className = 'wb-popover-label'>Background Grid</div>
                            <div className = 'wb-popover-widths'>
                                {[ 'dots', 'lines', 'none' ].map(mode => (
                                    <button
                                        className = { doc.gridMode === mode ? 'active' : '' }
                                        key = { mode }
                                        onClick = { () => commitOperations([ {
                                            opId: uuidv4(),
                                            type: 'board_settings',
                                            settings: { gridMode: mode as any },
                                            hlc: nextHlc(actorId)
                                        } ], false) }
                                        type = 'button'>
                                        {mode.charAt(0).toUpperCase() + mode.slice(1)}
                                    </button>
                                ))}
                            </div>
                            <label className = 'wb-snap-toggle'>
                                <input
                                    checked = { Boolean(doc.snapToGrid) }
                                    onChange = { e => commitOperations([ {
                                        opId: uuidv4(),
                                        type: 'board_settings',
                                        settings: { snapToGrid: e.target.checked },
                                        hlc: nextHlc(actorId)
                                    } ], false) }
                                    type = 'checkbox' />
                                <span>Snap to Grid</span>
                            </label>
                        </div>
                    )}
                </div>
            </div>

            {/* 5. BOTTOM-RIGHT CONTROLS */}
            <div
                className = 'wb-bottom-right'
                onClick = { e => e.stopPropagation() }>
                <button
                    className = 'wb-ctrl-btn'
                    onClick = { () => handleZoomBy(-ZOOM_STEP) }
                    title = 'Zoom out'
                    type = 'button'>
                    <ZoomOut size = { 16 } />
                </button>
                <button
                    className = 'wb-zoom-pct-btn'
                    onClick = { () => dispatch(setCameraViewport({ x: 0, y: 0, zoom: 1 })) }
                    title = 'Reset zoom to 100%'
                    type = 'button'>
                    {Math.round(camera.zoom * 100)}%
                </button>
                <button
                    className = 'wb-ctrl-btn'
                    onClick = { () => handleZoomBy(ZOOM_STEP) }
                    title = 'Zoom in'
                    type = 'button'>
                    <ZoomIn size = { 16 } />
                </button>
                <button
                    className = 'wb-ctrl-btn'
                    onClick = { handleFitToScreen }
                    title = 'Fit to screen'
                    type = 'button'>
                    <Maximize2 size = { 15 } />
                </button>
                <button
                    className = 'wb-ctrl-btn'
                    onClick = { () => setShowHelpModal(true) }
                    title = 'Help & Keyboard Shortcuts'
                    type = 'button'>
                    <HelpCircle size = { 16 } />
                </button>
            </div>

            {/* Comments Drawer */}
            {commentsDrawer.open && (
                <CommentsDrawer
                    actorId = { actorId }
                    comments = { comments }
                    focusedObjectId = { commentsDrawer.objectId }
                    onAddComment = { submitComment }
                    onClose = { () => setCommentsDrawer({ open: false, objectId: null, coords: null }) }
                    onDeleteComment = { deleteComment }
                    onReact = { reactToComment }
                    onResolve = { resolveComment }
                    pendingCoords = { commentsDrawer.coords }
                    role = { role } />
            )}

            {/* Share Modal */}
            {showShareModal && activeBoard && (
                <ShareBoardModal
                    board = { activeBoard }
                    members = { members }
                    onClose = { () => setShowShareModal(false) }
                    role = { role } />
            )}

            {/* Template Gallery Modal */}
            {showTemplatesModal && (
                <TemplateGalleryModal
                    onClose = { () => setShowTemplatesModal(false) }
                    onSelectTemplate = { tplId => insertTemplate(tplId) } />
            )}

            {/* Help & Shortcuts Modal */}
            {showHelpModal && (
                <div
                    className = 'wb-modal-backdrop'
                    onClick = { () => setShowHelpModal(false) }>
                    <div
                        className = 'wb-modal wb-help-modal'
                        onClick = { e => e.stopPropagation() }>
                        <div className = 'wb-modal-header'>
                            <div>
                                <h3>Faceonn Whiteboard Shortcuts & Guide</h3>
                                <p>Pan with Hand tool (H), Space+Drag, or trackpad scroll. Zoom with Ctrl/Cmd + Wheel.</p>
                            </div>
                            <button
                                className = 'wb-modal-close'
                                onClick = { () => setShowHelpModal(false) }
                                type = 'button'>×</button>
                        </div>
                        <div className = 'wb-shortcuts-grid'>
                            {KEYBOARD_SHORTCUTS.map(s => (
                                <div
                                    className = 'wb-shortcut-row'
                                    key = { s.keys }>
                                    <span>{s.description}</span>
                                    <kbd>{s.keys}</kbd>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
