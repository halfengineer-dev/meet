import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import { getLocalParticipant } from '../../../base/participants/functions';
import {
    broadcastItemAdd,
    broadcastItemErase,
    broadcastLaserHide,
    broadcastLaserMove,
    broadcastStrokeEnd,
    broadcastStrokeStart,
    broadcastStrokeUpdate,
    redoAnnotation,
    setAnnotationTool,
    setAnnotationToolbarOpen,
    undoAnnotation
} from '../../actions';
import {
    LASER_THROTTLE_INTERVAL_MS,
    MAX_POINTS_PER_MESSAGE,
    MAX_POINTS_PER_STROKE,
    MAX_TEXT_LENGTH,
    REFERENCE_CANVAS_WIDTH,
    SHAPE_TOOLS,
    STROKE_BATCH_INTERVAL_MS
} from '../../constants';
import {
    AnnotationCanvasRenderer,
    ILiveShapePreview,
    ILiveStrokePreview
} from '../../engine/AnnotationCanvasRenderer';
import {
    canLocalAnnotate,
    canManageAnnotationPermissions,
    clientPointToNormalized,
    generateAnnotationId,
    getVisibleVideoContentRect,
    isScreenShareVisibleOnLargeVideo,
    normalizedToCanvasPoint
} from '../../functions';
import { liveAnnotationBus } from '../../liveAnnotationBus';
import { AnnotationItem, IAnnotationPoint, IVideoContentRect } from '../../types';

import AnnotationToolbar from './AnnotationToolbar';
import LaserPointerLayer from './LaserPointerLayer';

interface ITextDraft {
    point: IAnnotationPoint;
    value: string;
}

const useStyles = makeStyles()(() => ({
    overlayHost: {
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 5
    },
    videoAlignedBox: {
        position: 'absolute',
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 5
    },
    canvas: {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        display: 'block'
    },
    canvasInteractive: {
        pointerEvents: 'auto',
        touchAction: 'none'
    },
    canvasPassive: {
        pointerEvents: 'none',
        touchAction: 'auto'
    },
    textEditorBox: {
        position: 'absolute',
        zIndex: 11,
        pointerEvents: 'auto',
        minWidth: '160px',
        maxWidth: '360px'
    },
    textInput: {
        width: '100%',
        minHeight: '34px',
        padding: '4px 8px',
        borderRadius: '6px',
        border: '1.5px dashed rgba(255, 255, 255, 0.85)',
        backgroundColor: 'rgba(15, 17, 21, 0.72)',
        backdropFilter: 'blur(4px)',
        outline: 'none',
        resize: 'both',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        fontWeight: 600,
        lineHeight: 1.25,
        boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)'
    }
}));

function getCursorForTool(tool: string, interactive: boolean): string {
    if (!interactive || tool === 'pointer') {
        return 'default';
    }
    switch (tool) {
    case 'text':
        return 'text';
    case 'laser':
        return 'none';
    case 'eraser':
        return 'cell';
    default:
        return 'crosshair';
    }
}

/**
 * Transparent screen-annotation overlay synced directly to `#largeVideo` inside `#largeVideoContainer`.
 * Handles normalized coordinate mapping, high-frequency Pointer Events, Canvas 2D RAF rendering,
 * inline text editing, laser pointer tracking, and the Zoom-style floating toolbar.
 *
 * @returns {ReactElement | null}
 */
const ScreenAnnotationOverlay: React.FC = () => {
    const { classes, cx } = useStyles();
    const { t } = useTranslation();
    const dispatch = useDispatch();

    const annotationState = useSelector((state: IReduxState) => state['features/screen-annotation']);
    const isScreenShareOnStage = useSelector(isScreenShareVisibleOnLargeVideo);
    const localCanAnnotate = useSelector(canLocalAnnotate);
    const canManagePermissions = useSelector(canManageAnnotationPermissions);
    const localParticipant = useSelector(getLocalParticipant);

    const {
        activeTool,
        color,
        fontSize,
        isToolbarOpen,
        items,
        laserPointers,
        sessionId,
        strokeWidth
    } = annotationState;

    const hostRef = useRef<HTMLDivElement>(null);
    const videoBoxRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const textInputRef = useRef<HTMLTextAreaElement>(null);

    const [ containerSize, setContainerSize ] = useState({ height: 0, width: 0 });
    const [ videoRect, setVideoRect ] = useState<IVideoContentRect | null>(null);
    const [ activePopover, setActivePopover ] = useState<'shapes' | 'style' | 'clear' | 'more' | null>(null);
    const [ textDraft, setTextDraft ] = useState<ITextDraft | null>(null);

    const videoRectRef = useRef<IVideoContentRect | null>(null);
    const itemsRef = useRef<AnnotationItem[]>(items);
    const activeStrokeRef = useRef<{
        color: string;
        id: string;
        lastSendTs: number;
        lastSentIndex: number;
        points: IAnnotationPoint[];
        tool: 'pen' | 'highlighter';
        width: number;
    } | null>(null);
    const activeShapeRef = useRef<ILiveShapePreview | null>(null);
    const isErasingRef = useRef(false);
    const erasedInDragRef = useRef<Set<string>>(new Set());
    const lastLaserSendTsRef = useRef(0);
    const rafIdRef = useRef<number | null>(null);
    const activePointerIdRef = useRef<number | null>(null);

    itemsRef.current = items;
    videoRectRef.current = videoRect;

    const isVisible = Boolean(sessionId && isScreenShareOnStage);
    const isInteractive = Boolean(isVisible && isToolbarOpen && localCanAnnotate && activeTool !== 'pointer');

    const scheduleRender = useCallback(() => {
        if (rafIdRef.current !== null) {
            return;
        }

        rafIdRef.current = window.requestAnimationFrame(() => {
            rafIdRef.current = null;
            const canvas = canvasRef.current;
            const rect = videoRectRef.current;

            if (!canvas || !rect || rect.contentWidth <= 0 || rect.contentHeight <= 0) {
                return;
            }

            const ctx = canvas.getContext('2d');

            if (!ctx) {
                return;
            }

            const dpr = window.devicePixelRatio || 1;
            const targetW = Math.max(1, Math.round(rect.contentWidth * dpr));
            const targetH = Math.max(1, Math.round(rect.contentHeight * dpr));

            if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
            }

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const liveStrokes: ILiveStrokePreview[] = [
                ...liveAnnotationBus.getRemoteStrokes(sessionId)
            ];

            if (activeStrokeRef.current) {
                liveStrokes.push(activeStrokeRef.current);
            }

            AnnotationCanvasRenderer.renderScene(
                ctx,
                rect,
                itemsRef.current,
                liveStrokes,
                activeShapeRef.current
            );
        });
    }, [ sessionId ]);

    useEffect(() => {
        if (isVisible) {
            scheduleRender();
        }
    }, [ isVisible, items, scheduleRender, videoRect ]);

    useEffect(() => {
        if (!isVisible) {
            return;
        }

        const unsub = liveAnnotationBus.subscribe(scheduleRender);

        return () => {
            unsub();
        };
    }, [ isVisible, scheduleRender ]);

    useLayoutEffect(() => {
        if (!isVisible) {
            setVideoRect(null);

            return;
        }

        const containerEl = document.getElementById('largeVideoContainer');
        const videoEl = document.getElementById('largeVideo') as HTMLVideoElement | null;
        const wrapperEl = document.getElementById('largeVideoWrapper');

        if (!containerEl || !videoEl) {
            return;
        }

        const updateMeasurements = () => {
            const cRect = containerEl.getBoundingClientRect();

            setContainerSize(prev => (
                Math.abs(prev.width - cRect.width) < 0.5 && Math.abs(prev.height - cRect.height) < 0.5
                    ? prev
                    : { height: cRect.height, width: cRect.width }
            ));

            const nextVideoRect = getVisibleVideoContentRect(videoEl, containerEl);

            setVideoRect(prev => {
                if (!prev || !nextVideoRect) {
                    return nextVideoRect;
                }

                const unchanged
                    = Math.abs(prev.left - nextVideoRect.left) < 0.5
                    && Math.abs(prev.top - nextVideoRect.top) < 0.5
                    && Math.abs(prev.contentWidth - nextVideoRect.contentWidth) < 0.5
                    && Math.abs(prev.contentHeight - nextVideoRect.contentHeight) < 0.5
                    && Math.abs(prev.renderedWidth - nextVideoRect.renderedWidth) < 0.5
                    && Math.abs(prev.renderedHeight - nextVideoRect.renderedHeight) < 0.5;

                return unchanged ? prev : nextVideoRect;
            });
        };

        updateMeasurements();

        const resizeObserver = new ResizeObserver(updateMeasurements);

        resizeObserver.observe(containerEl);
        resizeObserver.observe(videoEl);
        if (wrapperEl) {
            resizeObserver.observe(wrapperEl);
        }

        videoEl.addEventListener('resize', updateMeasurements);
        videoEl.addEventListener('loadedmetadata', updateMeasurements);
        window.addEventListener('resize', updateMeasurements);
        document.addEventListener('fullscreenchange', updateMeasurements);

        const syncInterval = window.setInterval(updateMeasurements, 250);

        return () => {
            resizeObserver.disconnect();
            videoEl.removeEventListener('resize', updateMeasurements);
            videoEl.removeEventListener('loadedmetadata', updateMeasurements);
            window.removeEventListener('resize', updateMeasurements);
            document.removeEventListener('fullscreenchange', updateMeasurements);
            window.clearInterval(syncInterval);
        };
    }, [ isVisible ]);

    useEffect(() => {
        if (!isVisible) {
            activeStrokeRef.current = null;
            activeShapeRef.current = null;
            isErasingRef.current = false;
            setTextDraft(null);
            setActivePopover(null);
        }

        return () => {
            if (rafIdRef.current !== null) {
                window.cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
        };
    }, [ isVisible ]);

    useEffect(() => {
        if (textDraft) {
            window.setTimeout(() => {
                textInputRef.current?.focus();
            }, 0);
        }
    }, [ Boolean(textDraft) ]);

    useEffect(() => {
        if (!isVisible || !isToolbarOpen) {
            return;
        }

        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isTypingInInput = Boolean(
                target
                && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
            );

            if (e.key === 'Escape') {
                if (textDraft) {
                    e.stopPropagation();
                    setTextDraft(null);

                    return;
                }
                if (activePopover) {
                    e.stopPropagation();
                    setActivePopover(null);

                    return;
                }
                if (activeTool !== 'pointer') {
                    e.stopPropagation();
                    dispatch(setAnnotationTool('pointer'));

                    return;
                }
                dispatch(setAnnotationToolbarOpen(false));

                return;
            }

            if (isTypingInInput) {
                return;
            }

            const mod = e.metaKey || e.ctrlKey;

            if (mod && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                e.stopPropagation();
                if (e.shiftKey) {
                    dispatch(redoAnnotation());
                } else {
                    dispatch(undoAnnotation());
                }
            } else if (e.ctrlKey && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                e.stopPropagation();
                dispatch(redoAnnotation());
            }
        };

        window.addEventListener('keydown', onKeyDown, true);

        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [ activePopover, activeTool, dispatch, isToolbarOpen, isVisible, textDraft ]);

    const commitTextDraft = useCallback(() => {
        if (!textDraft || !sessionId || !localParticipant?.id) {
            setTextDraft(null);

            return;
        }

        const trimmed = textDraft.value.trim().slice(0, MAX_TEXT_LENGTH);

        setTextDraft(null);

        if (!trimmed) {
            return;
        }

        dispatch(broadcastItemAdd({
            authorId: localParticipant.id,
            authorName: localParticipant.name,
            color,
            createdAt: Date.now(),
            fontSize,
            id: generateAnnotationId(localParticipant.id),
            kind: 'text',
            position: textDraft.point,
            sessionId,
            text: trimmed
        }));
    }, [ color, dispatch, fontSize, localParticipant?.id, localParticipant?.name, sessionId, textDraft ]);

    const performEraseAtPoint = useCallback((point: IAnnotationPoint) => {
        const rect = videoRectRef.current;

        if (!rect || !sessionId || !localParticipant?.id) {
            return;
        }

        const hits = AnnotationCanvasRenderer.hitTest(point, itemsRef.current, rect);
        const erasable = hits.filter(item =>
            !erasedInDragRef.current.has(item.id)
            && (canManagePermissions || item.authorId === localParticipant.id)
        );

        if (!erasable.length) {
            return;
        }

        const ids = erasable.map(item => {
            erasedInDragRef.current.add(item.id);

            return item.id;
        });

        dispatch(broadcastItemErase(sessionId, ids, erasable));
    }, [ canManagePermissions, dispatch, localParticipant?.id, sessionId ]);

    const flushStrokeDelta = useCallback((force = false) => {
        const active = activeStrokeRef.current;

        if (!active || !sessionId) {
            return;
        }

        const now = Date.now();

        if (!force && now - active.lastSendTs < STROKE_BATCH_INTERVAL_MS) {
            return;
        }

        const unsent = active.points.slice(active.lastSentIndex);

        if (!unsent.length) {
            return;
        }

        for (let i = 0; i < unsent.length; i += MAX_POINTS_PER_MESSAGE) {
            const chunk = unsent.slice(i, i + MAX_POINTS_PER_MESSAGE);

            dispatch(broadcastStrokeUpdate({
                points: chunk,
                sessionId,
                strokeId: active.id
            }));
        }

        active.lastSentIndex = active.points.length;
        active.lastSendTs = now;
    }, [ dispatch, sessionId ]);

    const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!isInteractive || !sessionId || !localParticipant?.id) {
            return;
        }

        if (e.button !== 0 && e.pointerType === 'mouse') {
            return;
        }

        if (activePopover) {
            setActivePopover(null);
        }

        const rect = videoRectRef.current;
        const point = clientPointToNormalized(
            e.clientX,
            e.clientY,
            videoBoxRef.current,
            rect,
            false,
            e.pointerType === 'pen' ? e.pressure : undefined
        );

        if (!point) {
            return;
        }

        e.preventDefault();
        e.stopPropagation();

        if (activeTool === 'text') {
            if (textDraft) {
                commitTextDraft();
            }
            setTextDraft({ point, value: '' });

            return;
        }

        activePointerIdRef.current = e.pointerId;
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
            // Pointer capture may fail in synthetic events.
        }

        if (activeTool === 'pen' || activeTool === 'highlighter') {
            const strokeId = generateAnnotationId(localParticipant.id);

            activeStrokeRef.current = {
                color,
                id: strokeId,
                lastSendTs: Date.now(),
                lastSentIndex: 1,
                points: [ point ],
                tool: activeTool,
                width: strokeWidth
            };

            dispatch(broadcastStrokeStart({
                color,
                points: [ point ],
                sessionId,
                strokeId,
                tool: activeTool,
                width: strokeWidth
            }));
            scheduleRender();
        } else if (SHAPE_TOOLS.includes(activeTool)) {
            activeShapeRef.current = {
                color,
                end: point,
                start: point,
                tool: activeTool as 'arrow' | 'line' | 'rect' | 'ellipse',
                width: strokeWidth
            };
            scheduleRender();
        } else if (activeTool === 'eraser') {
            isErasingRef.current = true;
            erasedInDragRef.current.clear();
            performEraseAtPoint(point);
        } else if (activeTool === 'laser') {
            lastLaserSendTsRef.current = Date.now();
            dispatch(broadcastLaserMove(point.x, point.y, color));
        }
    }, [
        activePopover,
        activeTool,
        color,
        commitTextDraft,
        dispatch,
        isInteractive,
        localParticipant?.id,
        performEraseAtPoint,
        scheduleRender,
        sessionId,
        strokeWidth,
        textDraft
    ]);

    const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!isInteractive || !sessionId) {
            return;
        }

        const rect = videoRectRef.current;

        if (!rect) {
            return;
        }

        if (activeTool === 'laser') {
            const now = Date.now();

            if (now - lastLaserSendTsRef.current >= LASER_THROTTLE_INTERVAL_MS) {
                const pt = clientPointToNormalized(e.clientX, e.clientY, videoBoxRef.current, rect, false);

                if (pt) {
                    lastLaserSendTsRef.current = now;
                    dispatch(broadcastLaserMove(pt.x, pt.y, color));
                }
            }

            return;
        }

        if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
            return;
        }

        const point = clientPointToNormalized(
            e.clientX,
            e.clientY,
            videoBoxRef.current,
            rect,
            true,
            e.pointerType === 'pen' ? e.pressure : undefined
        );

        if (!point) {
            return;
        }

        if (activeStrokeRef.current) {
            e.preventDefault();
            const pts = activeStrokeRef.current.points;

            if (pts.length < MAX_POINTS_PER_STROKE) {
                const last = pts[pts.length - 1];
                const distPx = Math.hypot(
                    (point.x - last.x) * rect.renderedWidth,
                    (point.y - last.y) * rect.renderedHeight
                );

                if (distPx >= 1.5) {
                    pts.push(point);
                    scheduleRender();
                    flushStrokeDelta(false);
                }
            }
        } else if (activeShapeRef.current) {
            e.preventDefault();
            let adjustedEnd = point;

            if (e.shiftKey) {
                const start = activeShapeRef.current.start;
                const dx = point.x - start.x;
                const dy = point.y - start.y;

                if (activeShapeRef.current.tool === 'rect' || activeShapeRef.current.tool === 'ellipse') {
                    const aspect = rect.renderedHeight > 0 ? rect.renderedWidth / rect.renderedHeight : 1;
                    const size = Math.max(Math.abs(dx) * aspect, Math.abs(dy));

                    adjustedEnd = {
                        x: Math.max(0, Math.min(1, start.x + (Math.sign(dx || 1) * (size / aspect)))),
                        y: Math.max(0, Math.min(1, start.y + (Math.sign(dy || 1) * size)))
                    };
                }
            }

            activeShapeRef.current.end = adjustedEnd;
            scheduleRender();
        } else if (isErasingRef.current) {
            e.preventDefault();
            performEraseAtPoint(point);
        }
    }, [
        activeTool,
        color,
        dispatch,
        flushStrokeDelta,
        isInteractive,
        performEraseAtPoint,
        scheduleRender,
        sessionId
    ]);

    const finishGesture = useCallback((e?: React.PointerEvent<HTMLCanvasElement>, cancelled = false) => {
        if (e && activePointerIdRef.current !== null && e.pointerId === activePointerIdRef.current) {
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
                // Ignore if already released.
            }
        }
        activePointerIdRef.current = null;

        if (activeStrokeRef.current) {
            const finished = activeStrokeRef.current;

            activeStrokeRef.current = null;

            if (!cancelled && sessionId && localParticipant?.id && finished.points.length > 0) {
                dispatch(broadcastStrokeEnd({
                    authorId: localParticipant.id,
                    authorName: localParticipant.name,
                    color: finished.color,
                    createdAt: Date.now(),
                    id: finished.id,
                    kind: 'stroke',
                    points: finished.points,
                    sessionId,
                    tool: finished.tool,
                    width: finished.width
                }));
            }
            scheduleRender();
        }

        if (activeShapeRef.current) {
            const shape = activeShapeRef.current;

            activeShapeRef.current = null;

            const movedEnough = Math.hypot(
                shape.end.x - shape.start.x,
                shape.end.y - shape.start.y
            ) > 0.004;

            if (!cancelled && movedEnough && sessionId && localParticipant?.id) {
                dispatch(broadcastItemAdd({
                    authorId: localParticipant.id,
                    authorName: localParticipant.name,
                    color: shape.color,
                    createdAt: Date.now(),
                    end: shape.end,
                    id: generateAnnotationId(localParticipant.id),
                    kind: 'shape',
                    sessionId,
                    start: shape.start,
                    tool: shape.tool,
                    width: shape.width
                }));
            }
            scheduleRender();
        }

        if (isErasingRef.current) {
            isErasingRef.current = false;
            erasedInDragRef.current.clear();
        }
    }, [ dispatch, localParticipant?.id, localParticipant?.name, scheduleRender, sessionId ]);

    const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
        finishGesture(e, false);
    }, [ finishGesture ]);

    const handlePointerCancel = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
        finishGesture(e, true);
    }, [ finishGesture ]);

    const handlePointerLeave = useCallback(() => {
        if (activeTool === 'laser') {
            dispatch(broadcastLaserHide());
        }
    }, [ activeTool, dispatch ]);

    const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;

        setTextDraft(prev => (prev ? { ...prev, value: val } : null));
    }, []);

    const handleTextKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            commitTextDraft();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setTextDraft(null);
        }
    }, [ commitTextDraft ]);

    if (!isVisible) {
        return null;
    }

    const textDraftPos = textDraft && videoRect
        ? normalizedToCanvasPoint(textDraft.point, videoRect)
        : null;
    const textScale = videoRect
        ? Math.max(0.35, videoRect.renderedWidth / REFERENCE_CANVAS_WIDTH)
        : 1;

    return (
        <div
            className = { classes.overlayHost }
            ref = { hostRef }>
            {videoRect && (
                <div
                    className = { classes.videoAlignedBox }
                    ref = { videoBoxRef }
                    style = {{
                        height: `${videoRect.contentHeight}px`,
                        left: `${videoRect.left}px`,
                        top: `${videoRect.top}px`,
                        width: `${videoRect.contentWidth}px`
                    }}>
                    <canvas
                        aria-label = { t('screenAnnotation.canvasLabel', 'Shared screen annotation canvas') }
                        className = { cx(
                            classes.canvas,
                            isInteractive ? classes.canvasInteractive : classes.canvasPassive
                        ) }
                        onPointerCancel = { handlePointerCancel }
                        onPointerDown = { handlePointerDown }
                        onPointerLeave = { handlePointerLeave }
                        onPointerMove = { handlePointerMove }
                        onPointerUp = { handlePointerUp }
                        ref = { canvasRef }
                        style = {{
                            cursor: getCursorForTool(activeTool, isInteractive)
                        }} />

                    <LaserPointerLayer
                        localParticipantId = { localParticipant?.id }
                        pointers = { laserPointers }
                        rect = { videoRect } />

                    {textDraft && textDraftPos && (
                        <div
                            className = { classes.textEditorBox }
                            style = {{
                                left: `${Math.max(4, Math.min(videoRect.contentWidth - 170, textDraftPos.x))}px`,
                                top: `${Math.max(4, Math.min(videoRect.contentHeight - 44, textDraftPos.y))}px`
                            }}>
                            <textarea
                                aria-label = { t('screenAnnotation.textInputLabel', 'Annotation text') }
                                className = { classes.textInput }
                                maxLength = { MAX_TEXT_LENGTH }
                                onBlur = { commitTextDraft }
                                onChange = { handleTextChange }
                                onKeyDown = { handleTextKeyDown }
                                placeholder = { t('screenAnnotation.textPlaceholder', 'Type annotation...') }
                                ref = { textInputRef }
                                rows = { 1 }
                                style = {{
                                    color,
                                    fontSize: `${Math.max(12, Math.round(fontSize * textScale))}px`
                                }}
                                value = { textDraft.value } />
                        </div>
                    )}
                </div>
            )}

            {isToolbarOpen && (localCanAnnotate || canManagePermissions) && (
                <AnnotationToolbar
                    activePopover = { activePopover }
                    containerHeight = { containerSize.height }
                    containerWidth = { containerSize.width }
                    onChangePopover = { setActivePopover } />
            )}
        </div>
    );
};

export default ScreenAnnotationOverlay;
