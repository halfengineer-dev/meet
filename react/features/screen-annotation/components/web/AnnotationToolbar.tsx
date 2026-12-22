import {
    ArrowUpRight,
    Check,
    Circle,
    Crosshair,
    Eraser,
    GripHorizontal,
    Highlighter,
    Minus,
    MoreHorizontal,
    MousePointer2,
    Pencil,
    Redo2,
    Shapes,
    Square,
    Trash2,
    Type,
    Undo2,
    X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import { getLocalParticipant, getRemoteParticipants } from '../../../base/participants/functions';
import { setSeeWhatIsBeingShared } from '../../../large-video/actions.web';
import {
    broadcastClearAnnotations,
    redoAnnotation,
    setAnnotationColor,
    setAnnotationFontSize,
    setAnnotationStrokeWidth,
    setAnnotationTool,
    setAnnotationToolbarOpen,
    undoAnnotation,
    updateAnnotationPermissionPolicy
} from '../../actions';
import {
    ANNOTATION_COLORS,
    SHAPE_TOOLS,
    STROKE_WIDTH_OPTIONS,
    TEXT_SIZE_OPTIONS
} from '../../constants';
import {
    canLocalAnnotate,
    canManageAnnotationPermissions,
    getActiveScreenShareInfo
} from '../../functions';
import { AnnotationPermissionMode, AnnotationTool } from '../../types';

type PopoverKind = 'shapes' | 'style' | 'clear' | 'more' | null;

interface IProps {
    activePopover: PopoverKind;
    containerHeight: number;
    containerWidth: number;
    onChangePopover: (popover: PopoverKind) => void;
}

const TOOLBAR_WIDTH = 48;
const SAFE_TOP_MARGIN = 64;
const SAFE_BOTTOM_MARGIN = 96;
const SAFE_LEFT_MARGIN = 16;

const useStyles = makeStyles()(() => ({
    toolbarRoot: {
        position: 'absolute',
        zIndex: 12,
        pointerEvents: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        width: `${TOOLBAR_WIDTH}px`,
        padding: '6px 4px',
        gap: '4px',
        backgroundColor: 'rgba(24, 26, 31, 0.94)',
        backdropFilter: 'blur(14px)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '14px',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.3)',
        color: '#F3F4F6',
        userSelect: 'none',
        touchAction: 'none'
    },
    dragHandle: {
        width: '100%',
        height: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'grab',
        color: 'rgba(255, 255, 255, 0.42)',
        borderRadius: '6px',
        '&:hover': {
            color: 'rgba(255, 255, 255, 0.78)'
        },
        '&:active': {
            cursor: 'grabbing'
        }
    },
    toolsScrollArea: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '4px',
        width: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': {
            display: 'none'
        }
    },
    divider: {
        width: '26px',
        height: '1px',
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        margin: '3px 0',
        flexShrink: 0
    },
    toolButton: {
        position: 'relative',
        width: '38px',
        height: '38px',
        minWidth: '38px',
        minHeight: '38px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '10px',
        border: '1px solid transparent',
        backgroundColor: 'transparent',
        color: '#D1D5DB',
        cursor: 'pointer',
        padding: 0,
        transition: 'background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 100ms ease',
        '&:hover:not(:disabled)': {
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            color: '#FFFFFF'
        },
        '&:focus-visible': {
            outline: '2px solid #3B82F6',
            outlineOffset: '1px'
        },
        '&:disabled': {
            opacity: 0.36,
            cursor: 'not-allowed'
        }
    },
    toolButtonActive: {
        backgroundColor: 'rgba(37, 99, 235, 0.28)',
        borderColor: 'rgba(96, 165, 250, 0.65)',
        color: '#FFFFFF',
        '&:hover:not(:disabled)': {
            backgroundColor: 'rgba(37, 99, 235, 0.38)'
        }
    },
    dangerButton: {
        color: '#FCA5A5',
        '&:hover:not(:disabled)': {
            backgroundColor: 'rgba(239, 68, 68, 0.18)',
            color: '#FEE2E2'
        }
    },
    closeButton: {
        color: '#D1D5DB',
        '&:hover:not(:disabled)': {
            backgroundColor: 'rgba(239, 68, 68, 0.22)',
            color: '#FFFFFF'
        }
    },
    colorSwatchOuter: {
        width: '20px',
        height: '20px',
        borderRadius: '50%',
        border: '2px solid rgba(255, 255, 255, 0.85)',
        boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.45)',
        display: 'block'
    },
    shapeSubBadge: {
        position: 'absolute',
        right: '4px',
        bottom: '4px',
        width: '5px',
        height: '5px',
        borderRight: '1.5px solid currentColor',
        borderBottom: '1.5px solid currentColor',
        opacity: 0.7
    },
    popover: {
        position: 'absolute',
        left: `${TOOLBAR_WIDTH + 10}px`,
        top: 0,
        pointerEvents: 'auto',
        minWidth: '220px',
        maxWidth: '280px',
        padding: '12px',
        backgroundColor: 'rgba(24, 26, 31, 0.97)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        borderRadius: '12px',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
        color: '#F3F4F6',
        zIndex: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontSize: '12px'
    },
    shapesPopover: {
        top: '124px'
    },
    stylePopover: {
        top: '210px'
    },
    clearPopover: {
        top: '340px'
    },
    morePopover: {
        top: '280px'
    },
    popoverTitle: {
        fontSize: '11px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        color: '#9CA3AF'
    },
    paletteGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '8px'
    },
    paletteSwatchBtn: {
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        border: '2px solid rgba(255, 255, 255, 0.25)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        transition: 'transform 120ms ease, border-color 120ms ease',
        '&:hover': {
            transform: 'scale(1.08)'
        },
        '&:focus-visible': {
            outline: '2px solid #3B82F6',
            outlineOffset: '2px'
        }
    },
    paletteSwatchSelected: {
        borderColor: '#FFFFFF',
        boxShadow: '0 0 0 2px #3B82F6'
    },
    customColorLabel: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        paddingTop: '4px',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
        color: '#D1D5DB',
        fontSize: '12px'
    },
    customColorInput: {
        width: '32px',
        height: '24px',
        padding: 0,
        border: '1px solid rgba(255, 255, 255, 0.25)',
        borderRadius: '6px',
        backgroundColor: 'transparent',
        cursor: 'pointer'
    },
    rowOptions: {
        display: 'flex',
        gap: '6px',
        flexWrap: 'wrap'
    },
    chipBtn: {
        flex: '1 1 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: '6px 8px',
        borderRadius: '8px',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        color: '#E5E7EB',
        fontSize: '12px',
        fontWeight: 500,
        cursor: 'pointer',
        '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.12)'
        },
        '&:focus-visible': {
            outline: '2px solid #3B82F6'
        }
    },
    chipBtnActive: {
        backgroundColor: 'rgba(37, 99, 235, 0.32)',
        borderColor: '#60A5FA',
        color: '#FFFFFF'
    },
    thicknessDot: {
        backgroundColor: 'currentColor',
        borderRadius: '50%',
        display: 'inline-block'
    },
    actionRowBtn: {
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        padding: '8px 10px',
        borderRadius: '8px',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        color: '#F3F4F6',
        fontSize: '12px',
        fontWeight: 500,
        cursor: 'pointer',
        textAlign: 'left',
        '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.1)'
        },
        '&:focus-visible': {
            outline: '2px solid #3B82F6'
        }
    },
    dangerRowBtn: {
        borderColor: 'rgba(239, 68, 68, 0.35)',
        backgroundColor: 'rgba(239, 68, 68, 0.14)',
        color: '#FECACA',
        '&:hover': {
            backgroundColor: 'rgba(239, 68, 68, 0.25)'
        }
    },
    participantList: {
        maxHeight: '140px',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        paddingTop: '4px',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)'
    },
    participantCheckboxRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '4px 6px',
        borderRadius: '6px',
        cursor: 'pointer',
        fontSize: '12px',
        color: '#E5E7EB',
        '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.08)'
        }
    },
    mutedHintText: {
        color: '#9CA3AF',
        fontSize: '11px'
    },
    infoBodyText: {
        color: '#D1D5DB',
        lineHeight: '18px'
    },
    shortcutFooter: {
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
        color: '#9CA3AF',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontSize: '11px',
        paddingTop: '6px'
    }
}));

/**
 * Zoom-inspired dark floating vertical annotation toolbar anchored near the left edge
 * of the active shared-screen container.
 *
 * @param {IProps} props - Toolbar props.
 * @returns {ReactElement}
 */
const AnnotationToolbar: React.FC<IProps> = ({
    activePopover,
    containerHeight,
    containerWidth,
    onChangePopover
}) => {
    const { classes, cx } = useStyles();
    const { t } = useTranslation();
    const dispatch = useDispatch();

    const {
        activeTool,
        allowedParticipantIds,
        color,
        fontSize,
        items,
        permissionMode,
        redoStack,
        strokeWidth,
        undoStack
    } = useSelector((state: IReduxState) => state['features/screen-annotation']);
    const localCanAnnotate = useSelector(canLocalAnnotate);
    const canManagePermissions = useSelector(canManageAnnotationPermissions);
    const activeShare = useSelector(getActiveScreenShareInfo);
    const seeWhatIsBeingShared = useSelector(
        (state: IReduxState) => Boolean(state['features/large-video'].seeWhatIsBeingShared)
    );
    const localParticipant = useSelector(getLocalParticipant);
    const remoteParticipants = useSelector(getRemoteParticipants);

    const [ lastShapeTool, setLastShapeTool ] = useState<'arrow' | 'line' | 'rect' | 'ellipse'>('arrow');
    const [ position, setPosition ] = useState<{ left: number; top: number; } | null>(null);
    const dragRef = useRef<{
        originLeft: number;
        originTop: number;
        startX: number;
        startY: number;
    } | null>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);

    const maxToolbarHeight = Math.max(220, containerHeight - SAFE_TOP_MARGIN - SAFE_BOTTOM_MARGIN);

    const computedPosition = useMemo(() => {
        const estimatedHeight = Math.min(540, maxToolbarHeight);
        const defaultTop = Math.max(SAFE_TOP_MARGIN, Math.round((containerHeight - estimatedHeight) / 2));
        const rawLeft = position?.left ?? SAFE_LEFT_MARGIN;
        const rawTop = position?.top ?? defaultTop;

        return {
            left: Math.max(8, Math.min(Math.max(8, containerWidth - TOOLBAR_WIDTH - 12), rawLeft)),
            top: Math.max(
                SAFE_TOP_MARGIN,
                Math.min(Math.max(SAFE_TOP_MARGIN, containerHeight - estimatedHeight - SAFE_BOTTOM_MARGIN), rawTop)
            )
        };
    }, [ containerHeight, containerWidth, maxToolbarHeight, position ]);

    useEffect(() => {
        if (SHAPE_TOOLS.includes(activeTool)) {
            setLastShapeTool(activeTool as 'arrow' | 'line' | 'rect' | 'ellipse');
        }
    }, [ activeTool ]);

    const stopPointerPropagation = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
    }, []);

    const handleDragStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
            originLeft: computedPosition.left,
            originTop: computedPosition.top,
            startX: e.clientX,
            startY: e.clientY
        };
    }, [ computedPosition ]);

    const handleDragMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current) {
            return;
        }
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;

        setPosition({
            left: dragRef.current.originLeft + dx,
            top: dragRef.current.originTop + dy
        });
    }, []);

    const handleDragEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (dragRef.current) {
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
                // Ignore if already released.
            }
            dragRef.current = null;
        }
    }, []);

    const selectTool = useCallback((tool: AnnotationTool) => {
        if (tool !== 'pointer' && activeShare?.isLocal && !seeWhatIsBeingShared) {
            dispatch(setSeeWhatIsBeingShared(true));
        }
        dispatch(setAnnotationTool(tool));
        onChangePopover(null);
    }, [ activeShare?.isLocal, dispatch, onChangePopover, seeWhatIsBeingShared ]);

    const handleToolClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const tool = e.currentTarget.dataset.tool as AnnotationTool | undefined;

        if (tool) {
            selectTool(tool);
        }
    }, [ selectTool ]);

    const handleShapesButtonClick = useCallback(() => {
        if (!SHAPE_TOOLS.includes(activeTool)) {
            selectTool(lastShapeTool);
        }
        onChangePopover(activePopover === 'shapes' ? null : 'shapes');
    }, [ activePopover, activeTool, lastShapeTool, onChangePopover, selectTool ]);

    const handleShapeChipClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const shape = e.currentTarget.dataset.shape as 'arrow' | 'line' | 'rect' | 'ellipse' | undefined;

        if (shape) {
            setLastShapeTool(shape);
            selectTool(shape);
        }
    }, [ selectTool ]);

    const handlePopoverToggle = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const pop = e.currentTarget.dataset.popover as PopoverKind | undefined;

        if (pop) {
            onChangePopover(activePopover === pop ? null : pop);
        }
    }, [ activePopover, onChangePopover ]);

    const handlePresetColorClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const hex = e.currentTarget.dataset.color;

        if (hex) {
            dispatch(setAnnotationColor(hex));
        }
    }, [ dispatch ]);

    const handleCustomColorChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        dispatch(setAnnotationColor(e.target.value.toUpperCase()));
    }, [ dispatch ]);

    const handleWidthChipClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const val = Number(e.currentTarget.dataset.width);

        if (Number.isFinite(val)) {
            dispatch(setAnnotationStrokeWidth(val));
        }
    }, [ dispatch ]);

    const handleFontSizeChipClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const val = Number(e.currentTarget.dataset.fontsize);

        if (Number.isFinite(val)) {
            dispatch(setAnnotationFontSize(val));
        }
    }, [ dispatch ]);

    const handleUndoClick = useCallback(() => {
        dispatch(undoAnnotation());
    }, [ dispatch ]);

    const handleRedoClick = useCallback(() => {
        dispatch(redoAnnotation());
    }, [ dispatch ]);

    const handleClearActionClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const scope = e.currentTarget.dataset.scope as 'all' | 'own' | undefined;

        if (scope) {
            dispatch(broadcastClearAnnotations(scope));
            onChangePopover(null);
        }
    }, [ dispatch, onChangePopover ]);

    const handlePermissionClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const mode = e.currentTarget.dataset.mode as AnnotationPermissionMode | undefined;

        if (mode) {
            dispatch(updateAnnotationPermissionPolicy(mode, allowedParticipantIds));
        }
    }, [ allowedParticipantIds, dispatch ]);

    const handleToggleParticipant = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const participantId = e.currentTarget.dataset.participantId;

        if (!participantId) {
            return;
        }
        const exists = allowedParticipantIds.includes(participantId);
        const nextIds = exists
            ? allowedParticipantIds.filter(id => id !== participantId)
            : [ ...allowedParticipantIds, participantId ];

        dispatch(updateAnnotationPermissionPolicy('moderator_controlled', nextIds));
    }, [ allowedParticipantIds, dispatch ]);

    const handleCloseClick = useCallback(() => {
        onChangePopover(null);
        dispatch(setAnnotationToolbarOpen(false));
    }, [ dispatch, onChangePopover ]);

    const realRemoteParticipants = useMemo(() => {
        const list: Array<{ id: string; name: string; }> = [];

        remoteParticipants.forEach(p => {
            if (!p.fakeParticipant && !p.botType && p.id !== localParticipant?.id) {
                list.push({ id: p.id, name: p.name || 'Participant' });
            }
        });

        return list;
    }, [ localParticipant?.id, remoteParticipants ]);

    const ActiveShapeIcon = useMemo(() => {
        switch (lastShapeTool) {
        case 'line':
            return Minus;
        case 'rect':
            return Square;
        case 'ellipse':
            return Circle;
        case 'arrow':
        default:
            return ArrowUpRight;
        }
    }, [ lastShapeTool ]);

    const isShapeActive = SHAPE_TOOLS.includes(activeTool);
    const hasOwnItems = items.some(item => item.authorId === localParticipant?.id);
    const canClearAny = (canManagePermissions && items.length > 0) || hasOwnItems;

    const handleToolbarKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const buttons = Array.from(
                toolbarRef.current?.querySelectorAll<HTMLButtonElement>('[data-annotation-tool-btn="true"]:not(:disabled)') ?? []
            );

            if (!buttons.length) {
                return;
            }

            const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);

            if (idx === -1) {
                return;
            }

            e.preventDefault();
            const nextIdx = e.key === 'ArrowDown'
                ? (idx + 1) % buttons.length
                : (idx - 1 + buttons.length) % buttons.length;

            buttons[nextIdx]?.focus();
        }
    }, []);

    return (
        <div
            aria-label = { t('screenAnnotation.toolbarLabel', 'Screen annotation tools') }
            aria-orientation = 'vertical'
            className = { classes.toolbarRoot }
            onKeyDown = { handleToolbarKeyDown }
            onPointerDown = { stopPointerPropagation }
            ref = { toolbarRef }
            role = 'toolbar'
            style = {{
                left: `${computedPosition.left}px`,
                maxHeight: `${maxToolbarHeight}px`,
                top: `${computedPosition.top}px`
            }}>
            <div
                aria-label = { t('screenAnnotation.dragToolbar', 'Drag annotation toolbar') }
                className = { classes.dragHandle }
                onPointerCancel = { handleDragEnd }
                onPointerDown = { handleDragStart }
                onPointerMove = { handleDragMove }
                onPointerUp = { handleDragEnd }
                title = { t('screenAnnotation.dragToolbar', 'Drag toolbar') }>
                <GripHorizontal size = { 14 } />
            </div>

            <div className = { classes.toolsScrollArea }>
                {/* 1. Pointer / Cursor */}
                <button
                    aria-label = { t('screenAnnotation.tools.pointer', 'Pointer') }
                    aria-pressed = { activeTool === 'pointer' }
                    className = { cx(classes.toolButton, activeTool === 'pointer' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-tool = 'pointer'
                    onClick = { handleToolClick }
                    title = { t('screenAnnotation.tools.pointer', 'Pointer (interact normally)') }
                    type = 'button'>
                    <MousePointer2 size = { 18 } />
                </button>

                {/* 2. Pen */}
                <button
                    aria-label = { t('screenAnnotation.tools.pen', 'Draw') }
                    aria-pressed = { activeTool === 'pen' }
                    className = { cx(classes.toolButton, activeTool === 'pen' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-tool = 'pen'
                    disabled = { !localCanAnnotate }
                    onClick = { handleToolClick }
                    title = { t('screenAnnotation.tools.pen', 'Pen') }
                    type = 'button'>
                    <Pencil size = { 18 } />
                </button>

                {/* 3. Highlighter */}
                <button
                    aria-label = { t('screenAnnotation.tools.highlighter', 'Highlighter') }
                    aria-pressed = { activeTool === 'highlighter' }
                    className = { cx(classes.toolButton, activeTool === 'highlighter' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-tool = 'highlighter'
                    disabled = { !localCanAnnotate }
                    onClick = { handleToolClick }
                    title = { t('screenAnnotation.tools.highlighter', 'Highlighter') }
                    type = 'button'>
                    <Highlighter size = { 18 } />
                </button>

                {/* 4. Arrow & Shapes */}
                <button
                    aria-expanded = { activePopover === 'shapes' }
                    aria-haspopup = 'menu'
                    aria-label = { t('screenAnnotation.tools.shapes', 'Arrow & Shapes') }
                    aria-pressed = { isShapeActive }
                    className = { cx(classes.toolButton, isShapeActive && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    disabled = { !localCanAnnotate }
                    onClick = { handleShapesButtonClick }
                    title = { t('screenAnnotation.tools.shapes', 'Arrow & Shapes') }
                    type = 'button'>
                    <ActiveShapeIcon size = { 18 } />
                    <span className = { classes.shapeSubBadge } />
                </button>

                {/* 5. Text */}
                <button
                    aria-label = { t('screenAnnotation.tools.text', 'Text') }
                    aria-pressed = { activeTool === 'text' }
                    className = { cx(classes.toolButton, activeTool === 'text' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-tool = 'text'
                    disabled = { !localCanAnnotate }
                    onClick = { handleToolClick }
                    title = { t('screenAnnotation.tools.text', 'Text') }
                    type = 'button'>
                    <Type size = { 18 } />
                </button>

                {/* 6. Spotlight / Laser Pointer */}
                <button
                    aria-label = { t('screenAnnotation.tools.laser', 'Laser pointer') }
                    aria-pressed = { activeTool === 'laser' }
                    className = { cx(classes.toolButton, activeTool === 'laser' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-tool = 'laser'
                    disabled = { !localCanAnnotate }
                    onClick = { handleToolClick }
                    title = { t('screenAnnotation.tools.laser', 'Spotlight / Laser pointer') }
                    type = 'button'>
                    <Crosshair size = { 18 } />
                </button>

                {/* 7. Eraser */}
                <button
                    aria-label = { t('screenAnnotation.tools.eraser', 'Eraser') }
                    aria-pressed = { activeTool === 'eraser' }
                    className = { cx(classes.toolButton, activeTool === 'eraser' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-tool = 'eraser'
                    disabled = { !localCanAnnotate }
                    onClick = { handleToolClick }
                    title = { t('screenAnnotation.tools.eraser', 'Eraser') }
                    type = 'button'>
                    <Eraser size = { 18 } />
                </button>

                <div className = { classes.divider } />

                {/* 8. Color & Thickness Selector */}
                <button
                    aria-expanded = { activePopover === 'style' }
                    aria-haspopup = 'dialog'
                    aria-label = { t('screenAnnotation.tools.colorAndSize', 'Color & Stroke Size') }
                    className = { cx(classes.toolButton, activePopover === 'style' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-popover = 'style'
                    onClick = { handlePopoverToggle }
                    title = { t('screenAnnotation.tools.colorAndSize', 'Color & thickness') }
                    type = 'button'>
                    <span
                        className = { classes.colorSwatchOuter }
                        style = {{ backgroundColor: color }} />
                </button>

                {/* 9. Undo */}
                <button
                    aria-label = { t('screenAnnotation.tools.undo', 'Undo') }
                    className = { classes.toolButton }
                    data-annotation-tool-btn = 'true'
                    disabled = { undoStack.length === 0 }
                    onClick = { handleUndoClick }
                    title = { t('screenAnnotation.tools.undoShortcut', 'Undo (Ctrl/Cmd+Z)') }
                    type = 'button'>
                    <Undo2 size = { 18 } />
                </button>

                {/* 10. Redo */}
                <button
                    aria-label = { t('screenAnnotation.tools.redo', 'Redo') }
                    className = { classes.toolButton }
                    data-annotation-tool-btn = 'true'
                    disabled = { redoStack.length === 0 }
                    onClick = { handleRedoClick }
                    title = { t('screenAnnotation.tools.redoShortcut', 'Redo (Ctrl/Cmd+Shift+Z)') }
                    type = 'button'>
                    <Redo2 size = { 18 } />
                </button>

                {/* 11. Clear */}
                <button
                    aria-expanded = { activePopover === 'clear' }
                    aria-haspopup = 'dialog'
                    aria-label = { t('screenAnnotation.tools.clearAll', 'Clear annotations') }
                    className = { cx(classes.toolButton, classes.dangerButton) }
                    data-annotation-tool-btn = 'true'
                    data-popover = 'clear'
                    disabled = { !canClearAny }
                    onClick = { handlePopoverToggle }
                    title = { t('screenAnnotation.tools.clearAll', 'Clear annotations') }
                    type = 'button'>
                    <Trash2 size = { 18 } />
                </button>

                {/* 12. More Options / Permissions */}
                <button
                    aria-expanded = { activePopover === 'more' }
                    aria-haspopup = 'dialog'
                    aria-label = { t('screenAnnotation.tools.more', 'More options') }
                    className = { cx(classes.toolButton, activePopover === 'more' && classes.toolButtonActive) }
                    data-annotation-tool-btn = 'true'
                    data-popover = 'more'
                    onClick = { handlePopoverToggle }
                    title = { t('screenAnnotation.tools.more', 'More & permissions') }
                    type = 'button'>
                    <MoreHorizontal size = { 18 } />
                </button>

                <div className = { classes.divider } />

                {/* 13. Close Annotation Toolbar */}
                <button
                    aria-label = { t('screenAnnotation.tools.close', 'Close annotation') }
                    className = { cx(classes.toolButton, classes.closeButton) }
                    data-annotation-tool-btn = 'true'
                    onClick = { handleCloseClick }
                    title = { t('screenAnnotation.tools.close', 'Close annotation') }
                    type = 'button'>
                    <X size = { 18 } />
                </button>
            </div>

            {/* Shapes Popover */}
            {activePopover === 'shapes' && (
                <div
                    aria-label = { t('screenAnnotation.tools.shapes', 'Shapes') }
                    className = { cx(classes.popover, classes.shapesPopover) }
                    role = 'dialog'>
                    <span className = { classes.popoverTitle }>
                        {t('screenAnnotation.shapesTitle', 'Arrows & Shapes')}
                    </span>
                    <div className = { classes.rowOptions }>
                        {[
                            { icon: ArrowUpRight, id: 'arrow' as const, label: t('screenAnnotation.tools.arrow', 'Arrow') },
                            { icon: Minus, id: 'line' as const, label: t('screenAnnotation.tools.line', 'Line') },
                            { icon: Square, id: 'rect' as const, label: t('screenAnnotation.tools.rect', 'Rectangle') },
                            { icon: Circle, id: 'ellipse' as const, label: t('screenAnnotation.tools.ellipse', 'Ellipse') }
                        ].map(({ icon: IconComp, id, label }) => (
                            <button
                                className = { cx(classes.chipBtn, activeTool === id && classes.chipBtnActive) }
                                data-shape = { id }
                                key = { id }
                                onClick = { handleShapeChipClick }
                                type = 'button'>
                                <IconComp size = { 15 } />
                                <span>{label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Color & Thickness Popover */}
            {activePopover === 'style' && (
                <div
                    aria-label = { t('screenAnnotation.tools.colorAndSize', 'Color and thickness') }
                    className = { cx(classes.popover, classes.stylePopover) }
                    role = 'dialog'>
                    <span className = { classes.popoverTitle }>
                        {t('screenAnnotation.colorTitle', 'Color')}
                    </span>
                    <div className = { classes.paletteGrid }>
                        {ANNOTATION_COLORS.map(preset => {
                            const selected = color.toUpperCase() === preset.hex.toUpperCase();
                            const checkColor = preset.hex === '#FFFFFF' || preset.hex === '#FFD60A'
                                ? '#111111'
                                : '#FFFFFF';

                            return (
                                <button
                                    aria-label = { preset.label }
                                    aria-pressed = { selected }
                                    className = { cx(
                                        classes.paletteSwatchBtn,
                                        selected && classes.paletteSwatchSelected
                                    ) }
                                    data-color = { preset.hex }
                                    key = { preset.key }
                                    onClick = { handlePresetColorClick }
                                    style = {{ backgroundColor: preset.hex }}
                                    title = { preset.label }
                                    type = 'button'>
                                    {selected && (
                                        <Check
                                            color = { checkColor }
                                            size = { 15 }
                                            strokeWidth = { 3 } />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    <label className = { classes.customColorLabel }>
                        <span>{t('screenAnnotation.customColor', 'Custom color')}</span>
                        <input
                            aria-label = { t('screenAnnotation.customColor', 'Custom color') }
                            className = { classes.customColorInput }
                            onChange = { handleCustomColorChange }
                            type = 'color'
                            value = { color } />
                    </label>

                    <span className = { classes.popoverTitle }>
                        {activeTool === 'text'
                            ? t('screenAnnotation.textSizeTitle', 'Text Size')
                            : t('screenAnnotation.strokeWidthTitle', 'Stroke Thickness')}
                    </span>
                    <div className = { classes.rowOptions }>
                        {activeTool === 'text'
                            ? TEXT_SIZE_OPTIONS.map(opt => (
                                <button
                                    className = { cx(classes.chipBtn, fontSize === opt.value && classes.chipBtnActive) }
                                    data-fontsize = { opt.value }
                                    key = { opt.value }
                                    onClick = { handleFontSizeChipClick }
                                    type = 'button'>
                                    {opt.label}
                                </button>
                            ))
                            : STROKE_WIDTH_OPTIONS.map(opt => (
                                <button
                                    className = { cx(classes.chipBtn, strokeWidth === opt.value && classes.chipBtnActive) }
                                    data-width = { opt.value }
                                    key = { opt.value }
                                    onClick = { handleWidthChipClick }
                                    title = { opt.label }
                                    type = 'button'>
                                    <span
                                        className = { classes.thicknessDot }
                                        style = {{
                                            height: `${Math.min(14, opt.value + 2)}px`,
                                            width: `${Math.min(14, opt.value + 2)}px`
                                        }} />
                                    <span>{opt.label}</span>
                                </button>
                            ))}
                    </div>
                </div>
            )}

            {/* Clear Confirmation Popover */}
            {activePopover === 'clear' && (
                <div
                    aria-label = { t('screenAnnotation.clearTitle', 'Clear annotations') }
                    className = { cx(classes.popover, classes.clearPopover) }
                    role = 'dialog'>
                    <span className = { classes.popoverTitle }>
                        {t('screenAnnotation.clearTitle', 'Clear Annotations')}
                    </span>
                    {hasOwnItems && (
                        <button
                            className = { classes.actionRowBtn }
                            data-scope = 'own'
                            onClick = { handleClearActionClick }
                            type = 'button'>
                            <span>{t('screenAnnotation.clearOwn', 'Clear my drawings')}</span>
                        </button>
                    )}
                    {canManagePermissions && items.length > 0 && (
                        <button
                            className = { cx(classes.actionRowBtn, classes.dangerRowBtn) }
                            data-scope = 'all'
                            onClick = { handleClearActionClick }
                            type = 'button'>
                            <span>{t('screenAnnotation.clearAll', 'Clear all annotations')}</span>
                            <Trash2 size = { 14 } />
                        </button>
                    )}
                </div>
            )}

            {/* More / Permissions Popover */}
            {activePopover === 'more' && (
                <div
                    aria-label = { t('screenAnnotation.permissionsTitle', 'Annotation permissions') }
                    className = { cx(classes.popover, classes.morePopover) }
                    role = 'dialog'>
                    <span className = { classes.popoverTitle }>
                        {t('screenAnnotation.permissionsTitle', 'Annotation Access')}
                    </span>
                    {canManagePermissions ? (
                        <>
                            {[
                                {
                                    id: 'presenter_only' as const,
                                    label: t('screenAnnotation.permissions.presenterOnly', 'Presenter & moderators only')
                                },
                                {
                                    id: 'all_participants' as const,
                                    label: t('screenAnnotation.permissions.allParticipants', 'Everyone can annotate')
                                },
                                {
                                    id: 'moderator_controlled' as const,
                                    label: t('screenAnnotation.permissions.selected', 'Selected participants')
                                },
                                {
                                    id: 'disabled' as const,
                                    label: t('screenAnnotation.permissions.disabled', 'Disable annotations')
                                }
                            ].map(option => (
                                <button
                                    className = { cx(
                                        classes.actionRowBtn,
                                        permissionMode === option.id && classes.chipBtnActive
                                    ) }
                                    data-mode = { option.id }
                                    key = { option.id }
                                    onClick = { handlePermissionClick }
                                    type = 'button'>
                                    <span>{option.label}</span>
                                    {permissionMode === option.id && <Check size = { 14 } />}
                                </button>
                            ))}

                            {permissionMode === 'moderator_controlled' && (
                                <div className = { classes.participantList }>
                                    {realRemoteParticipants.length === 0 ? (
                                        <span className = { classes.mutedHintText }>
                                            {t('screenAnnotation.noOtherParticipants', 'No other participants in meeting')}
                                        </span>
                                    ) : (
                                        realRemoteParticipants.map(p => (
                                            <label
                                                className = { classes.participantCheckboxRow }
                                                key = { p.id }>
                                                <input
                                                    checked = { allowedParticipantIds.includes(p.id) }
                                                    data-participant-id = { p.id }
                                                    onChange = { handleToggleParticipant }
                                                    type = 'checkbox' />
                                                <span>{p.name}</span>
                                            </label>
                                        ))
                                    )}
                                </div>
                            )}
                        </>
                    ) : (
                        <div className = { classes.infoBodyText }>
                            {permissionMode === 'all_participants'
                                ? t('screenAnnotation.status.allAllowed', 'Everyone in this meeting can annotate.')
                                : t('screenAnnotation.status.controlled', 'Annotations are controlled by the presenter and moderators.')}
                        </div>
                    )}

                    <div className = { classes.shortcutFooter }>
                        <Shapes size = { 13 } />
                        <span>{t('screenAnnotation.shortcutHint', 'Esc: exit tool • Ctrl/Cmd+Z: undo')}</span>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AnnotationToolbar;
