/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles, react-native/no-color-literals */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { v4 as uuidv4 } from 'uuid';

import { IReduxState } from '../../app/types';
import { setActiveTool, setCameraViewport, setSelection } from '../actions';
import { KANBAN_DEFAULT_COLUMNS, MAX_ZOOM, MIN_ZOOM, STICKY_PALETTE } from '../constants';
import { nextHlc } from '../crdt';
import { canCommentWhiteboard, canEditWhiteboard } from '../functions';
import {
    IAlignmentGuide,
    MindMapLayoutDirection,
    buildFreehandOutlinePath,
    computeAlignmentGuides,
    computeMindMapLayoutPositions,
    computePointsBounds,
    isPointNearObject,
    snapValue
} from '../geometry';
import {
    WhiteboardComment,
    WhiteboardObject,
    WhiteboardObjectType,
    WhiteboardOperation,
    WhiteboardPoint,
    WhiteboardTool
} from '../types';

import { ContextInspectorBar } from './ContextInspectorBar';
import { ObjectNodeRenderer } from './ObjectNodeRenderer';

interface IInfiniteCanvasProps {
    actorId: string;
    actorName: string;
    onCommitOps: (ops: WhiteboardOperation[], recordHistory?: boolean) => void;
    onOpenComments: (objectId?: string | null, coords?: { x: number; y: number; }) => void;
    onOpenTemplates: () => void;
    onSendCursor: (cursor: { x: number; y: number; } | null, selectedIds?: string[], activity?: string | null) => void;
}

type InteractionMode =
    | { type: 'none'; }
    | { startCamX: number; startCamY: number; startClientX: number; startClientY: number; type: 'pan'; }
    | { points: WhiteboardPoint[]; tool: 'pen' | 'highlighter'; type: 'draw'; }
    | { startX: number; startY: number; tool: WhiteboardTool; type: 'create_drag'; x: number; y: number; }
    | { fromId: string | null; startX: number; startY: number; toId: string | null; type: 'connector'; x2: number; y2: number; }
    | { initialPositions: Record<string, { x: number; y: number; }>; startWorldX: number; startWorldY: number; type: 'move'; }
    | {
        handle: string;
        objectId: string;
        orig: { height: number; width: number; x: number; y: number; };
        startWorldX: number;
        startWorldY: number;
        type: 'resize';
    }
    | { centerX: number; centerY: number; objectId: string; type: 'rotate'; }
    | { curX: number; curY: number; startX: number; startY: number; type: 'marquee'; }
    | { erasedIds: Set<string>; type: 'erase'; };

const SHAPE_TOOLS = new Set<WhiteboardTool>([
    'rect', 'rounded_rect', 'circle', 'ellipse', 'triangle', 'diamond', 'polygon',
    'line', 'arrow', 'double_arrow', 'diagram_node'
]);

export const InfiniteCanvas: React.FC<IInfiniteCanvasProps> = ({
    actorId,
    actorName,
    onCommitOps,
    onOpenComments,
    onOpenTemplates,
    onSendCursor
}) => {
    const dispatch = useDispatch();
    const wbState = useSelector((state: IReduxState) => (state as any)['features/collab-whiteboard']);
    const {
        activeTool,
        camera,
        collaborators,
        comments,
        document: doc,
        role,
        selectedIds,
        toolSettings
    } = wbState;

    const canEdit = canEditWhiteboard(role);
    const canComment = canCommentWhiteboard(role);

    const containerRef = useRef<HTMLDivElement>(null);
    const [ spaceHeld, setSpaceHeld ] = useState(false);
    const [ editingId, setEditingId ] = useState<string | null>(null);
    const [ interaction, setInteraction ] = useState<InteractionMode>({ type: 'none' });
    const [ guides, setGuides ] = useState<IAlignmentGuide[]>([]);

    const objectsList = useMemo(
        () => Object.values(doc.objects || {}).filter((o: any) => !o.deletedAt) as WhiteboardObject[],
        [ doc.objects ]
    );

    const selectedObjects = useMemo(
        () => selectedIds.map((id: string) => doc.objects[id]).filter((o: any) => o && !o.deletedAt) as WhiteboardObject[],
        [ doc.objects, selectedIds ]
    );

    const commentCountsByObject = useMemo(() => {
        const counts: Record<string, number> = {};

        for (const c of (comments as WhiteboardComment[])) {
            if (c.objectId && !c.resolved && !c.parentId) {
                counts[c.objectId] = (counts[c.objectId] || 0) + 1;
            }
        }

        return counts;
    }, [ comments ]);

    const screenToWorld = useCallback((clientX: number, clientY: number) => {
        const rect = containerRef.current?.getBoundingClientRect();

        if (!rect) return { x: clientX, y: clientY };

        return {
            x: (clientX - rect.left - camera.x) / camera.zoom,
            y: (clientY - rect.top - camera.y) / camera.zoom
        };
    }, [ camera.x, camera.y, camera.zoom ]);

    // Track Space key for temporary Hand pan
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.code === 'Space' && !editingId && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
                setSpaceHeld(true);
            }
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'Space') setSpaceHeld(false);
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, [ editingId ]);

    // Wheel zoom & pan (smooth trackpad & mouse wheel)
    const handleWheel = useCallback((e: React.WheelEvent) => {
        e.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();

        if (!rect) return;

        if (e.ctrlKey || e.metaKey) {
            const zoomFactor = Math.exp(-e.deltaY * 0.005);
            const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom * zoomFactor));
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            const worldX = (mouseX - camera.x) / camera.zoom;
            const worldY = (mouseY - camera.y) / camera.zoom;

            dispatch(setCameraViewport({
                x: mouseX - worldX * nextZoom,
                y: mouseY - worldY * nextZoom,
                zoom: nextZoom
            }));
        } else {
            dispatch(setCameraViewport({
                ...camera,
                x: camera.x - e.deltaX,
                y: camera.y - e.deltaY
            }));
        }
    }, [ camera, dispatch ]);

    const findObjectAtPoint = useCallback((wx: number, wy: number): WhiteboardObject | null => {
        for (let i = objectsList.length - 1; i >= 0; i--) {
            const o = objectsList[i];

            if (o.type === 'connector') continue;
            if (isPointNearObject(o, wx, wy, 8)) return o;
        }

        return null;
    }, [ objectsList ]);

    const createNewObjectAt = useCallback((
            tool: WhiteboardTool,
            x: number,
            y: number,
            w?: number,
            h?: number
    ) => {
        if (!canEdit) return;
        const hlc = nextHlc(actorId);
        const id = uuidv4();
        const sx = snapValue(x, Boolean(doc.snapToGrid));
        const sy = snapValue(y, Boolean(doc.snapToGrid));

        let newObj: WhiteboardObject | null = null;

        if (tool === 'sticky') {
            const pal = STICKY_PALETTE.find(p => p.fill === toolSettings.stickyColor) || STICKY_PALETTE[0];

            newObj = {
                id, type: 'sticky',
                x: sx, y: sy, width: Math.max(150, w || 210), height: Math.max(120, h || 170),
                text: '',
                style: { fill: pal.fill, stroke: pal.border, textColor: pal.text, fontSize: 15 },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        } else if (tool === 'text') {
            newObj = {
                id, type: 'text',
                x: sx, y: sy, width: Math.max(240, w || 420), height: Math.max(44, h || 56),
                text: '',
                style: { textColor: toolSettings.strokeColor, fontSize: toolSettings.fontSize, fontWeight: toolSettings.fontWeight, textAlign: 'left' },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        } else if (tool === 'mindmap_node') {
            newObj = {
                id, type: 'mindmap_node',
                x: sx, y: sy, width: 190, height: 60,
                text: 'Central Topic',
                data: { rootId: id, parentId: null, layout: 'left-to-right', collapsed: false, isRoot: true },
                style: { fill: '#2563eb', stroke: '#1d4ed8', strokeWidth: 2, textColor: '#ffffff', fontSize: 16, fontWeight: 'bold' },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        } else if (tool === 'table') {
            newObj = {
                id, type: 'table',
                x: sx, y: sy, width: 640, height: 280,
                text: 'Data Table',
                data: {
                    columns: [
                        { id: 'c1', title: 'Task / Item', width: 220 },
                        { id: 'c2', title: 'Owner', width: 160 },
                        { id: 'c3', title: 'Status', width: 160 }
                    ],
                    rows: [ 'r1', 'r2', 'r3', 'r4' ],
                    cells: {
                        'r1:c1': { value: 'Define scope' },
                        'r1:c2': { value: actorName },
                        'r1:c3': { value: 'In Progress' }
                    }
                },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        } else if (tool === 'kanban') {
            const cols: Record<string, any> = {};

            KANBAN_DEFAULT_COLUMNS.forEach((c, idx) => {
                cols[c.id] = { ...c, order: idx };
            });
            const c1Id = `card-${uuidv4().slice(0, 6)}`;

            newObj = {
                id, type: 'kanban',
                x: sx, y: sy, width: 1040, height: 420,
                text: 'Workflow Kanban',
                data: {
                    columns: cols,
                    cards: {
                        [c1Id]: {
                            id: c1Id, columnId: 'todo', title: 'Kickoff action item',
                            description: 'Click to edit details', priority: 'medium',
                            assignee: actorName, dueDate: '', labels: [ 'Team' ], order: 0
                        }
                    }
                },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        } else if (tool === 'timeline') {
            newObj = {
                id, type: 'timeline',
                x: sx, y: sy, width: 860, height: 300,
                text: 'Project Timeline',
                data: {
                    zoomDays: 30,
                    tasks: {
                        t1: { id: 't1', title: 'Phase 1: Discovery', startDay: 0, durationDays: 7, owner: actorName, status: 'in_progress', color: '#2563eb', dependsOn: [] },
                        t2: { id: 't2', title: 'Phase 2: Delivery', startDay: 7, durationDays: 10, owner: actorName, status: 'planned', color: '#64748b', dependsOn: [ 't1' ] }
                    }
                },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        } else if (SHAPE_TOOLS.has(tool)) {
            const width = Math.max(40, w || 160);
            const height = Math.max(40, h || 96);

            newObj = {
                id,
                type: tool as WhiteboardObjectType,
                x: sx, y: sy, width, height,
                text: tool === 'diagram_node' ? 'Process' : '',
                data: tool === 'diagram_node' ? { shape: 'process' } : undefined,
                style: {
                    fill: toolSettings.fillColor,
                    stroke: toolSettings.strokeColor,
                    strokeWidth: toolSettings.strokeWidth,
                    strokeStyle: toolSettings.strokeStyle,
                    fontSize: toolSettings.fontSize,
                    textColor: '#0f172a'
                },
                createdBy: actorId, createdByName: actorName, updatedBy: actorId,
                createdAt: hlc.ts, updatedAt: hlc.ts, deletedAt: null, _hlc: hlc
            };
        }

        if (newObj) {
            onCommitOps([ {
                opId: uuidv4(),
                type: 'upsert_object',
                objectId: newObj.id,
                object: newObj,
                hlc
            } ], true);
            dispatch(setSelection([ newObj.id ]));
            if ([ 'sticky', 'text', 'mindmap_node', 'diagram_node' ].includes(newObj.type)) {
                setEditingId(newObj.id);
            }
            dispatch(setActiveTool('select'));
        }
    }, [ actorId, actorName, canEdit, dispatch, doc.snapToGrid, onCommitOps, toolSettings ]);

    const handleCanvasPointerDown = (e: React.PointerEvent) => {
        if (editingId) {
            setEditingId(null);
        }

        const isPanButton = e.button === 1 || activeTool === 'hand' || spaceHeld;

        if (isPanButton) {
            setInteraction({
                type: 'pan',
                startClientX: e.clientX,
                startClientY: e.clientY,
                startCamX: camera.x,
                startCamY: camera.y
            });

            return;
        }

        const pt = screenToWorld(e.clientX, e.clientY);

        if (activeTool === 'comment') {
            if (canComment) {
                const hit = findObjectAtPoint(pt.x, pt.y);

                onOpenComments(hit?.id || null, { x: pt.x, y: pt.y });
                dispatch(setActiveTool('select'));
            }

            return;
        }

        if (activeTool === 'select') {
            dispatch(setSelection([]));
            setInteraction({ type: 'marquee', startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });

            return;
        }

        if (!canEdit) return;

        if (activeTool === 'pen' || activeTool === 'highlighter') {
            setInteraction({
                type: 'draw',
                tool: activeTool,
                points: [ { x: pt.x, y: pt.y, pressure: e.pressure || 0.5 } ]
            });

            return;
        }

        if (activeTool === 'eraser') {
            const hit = findObjectAtPoint(pt.x, pt.y);
            const erased = new Set<string>();

            if (hit) {
                erased.add(hit.id);
                const hlc = nextHlc(actorId);

                onCommitOps([ { opId: uuidv4(), type: 'delete_object', objectId: hit.id, hlc } ], true);
            }
            setInteraction({ type: 'erase', erasedIds: erased });

            return;
        }

        if (activeTool === 'connector') {
            const hit = findObjectAtPoint(pt.x, pt.y);

            setInteraction({
                type: 'connector',
                startX: pt.x,
                startY: pt.y,
                x2: pt.x,
                y2: pt.y,
                fromId: hit?.id || null,
                toId: null
            });

            return;
        }

        setInteraction({
            type: 'create_drag',
            tool: activeTool,
            startX: pt.x,
            startY: pt.y,
            x: pt.x,
            y: pt.y
        });
    };

    const handleObjectPointerDown = (e: React.PointerEvent, obj: WhiteboardObject) => {
        if (activeTool === 'hand' || spaceHeld || e.button === 1) return;
        e.stopPropagation();

        if (activeTool === 'eraser' && canEdit) {
            const hlc = nextHlc(actorId);

            onCommitOps([ { opId: uuidv4(), type: 'delete_object', objectId: obj.id, hlc } ], true);

            return;
        }

        if (activeTool === 'comment' && canComment) {
            onOpenComments(obj.id, { x: obj.x + obj.width / 2, y: obj.y });

            return;
        }

        if (activeTool === 'connector' && canEdit) {
            const pt = screenToWorld(e.clientX, e.clientY);

            setInteraction({
                type: 'connector',
                startX: pt.x,
                startY: pt.y,
                x2: pt.x,
                y2: pt.y,
                fromId: obj.id,
                toId: null
            });

            return;
        }

        if (activeTool !== 'select') return;

        // Group selection expansion
        const groupIds = obj.groupId
            ? objectsList.filter(o => o.groupId === obj.groupId).map(o => o.id)
            : [ obj.id ];

        let nextSel: string[];

        if (e.shiftKey) {
            const set = new Set<string>(selectedIds);

            groupIds.forEach(gid => (set.has(gid) ? set.delete(gid) : set.add(gid)));
            nextSel = Array.from(set);
        } else {
            nextSel = selectedIds.includes(obj.id) ? selectedIds : groupIds;
        }

        dispatch(setSelection(nextSel));
        onSendCursor(screenToWorld(e.clientX, e.clientY), nextSel, 'selecting');

        if (!canEdit || obj.locked) return;

        const pt = screenToWorld(e.clientX, e.clientY);
        const initialPositions: Record<string, { x: number; y: number; }> = {};

        for (const id of nextSel) {
            const item = doc.objects[id];

            if (item && !item.locked) {
                initialPositions[id] = { x: item.x, y: item.y };
            }
        }
        setInteraction({
            type: 'move',
            startWorldX: pt.x,
            startWorldY: pt.y,
            initialPositions
        });
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        const pt = screenToWorld(e.clientX, e.clientY);

        onSendCursor(pt, selectedIds, interaction.type !== 'none' ? interaction.type : null);

        if (interaction.type === 'pan') {
            dispatch(setCameraViewport({
                ...camera,
                x: interaction.startCamX + (e.clientX - interaction.startClientX),
                y: interaction.startCamY + (e.clientY - interaction.startClientY)
            }));

            return;
        }

        if (interaction.type === 'draw') {
            const last = interaction.points[interaction.points.length - 1];

            if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2) {
                setInteraction({
                    ...interaction,
                    points: [ ...interaction.points, { x: pt.x, y: pt.y, pressure: e.pressure || 0.5 } ]
                });
            }

            return;
        }

        if (interaction.type === 'erase') {
            const hit = findObjectAtPoint(pt.x, pt.y);

            if (hit && !interaction.erasedIds.has(hit.id)) {
                interaction.erasedIds.add(hit.id);
                onCommitOps([ { opId: uuidv4(), type: 'delete_object', objectId: hit.id, hlc: nextHlc(actorId) } ], true);
            }

            return;
        }

        if (interaction.type === 'create_drag') {
            setInteraction({ ...interaction, x: pt.x, y: pt.y });

            return;
        }

        if (interaction.type === 'connector') {
            const hit = findObjectAtPoint(pt.x, pt.y);

            setInteraction({
                ...interaction,
                x2: pt.x,
                y2: pt.y,
                toId: hit && hit.id !== interaction.fromId ? hit.id : null
            });

            return;
        }

        if (interaction.type === 'marquee') {
            setInteraction({ ...interaction, curX: pt.x, curY: pt.y });

            return;
        }

        if (interaction.type === 'move') {
            const rawDx = pt.x - interaction.startWorldX;
            const rawDy = pt.y - interaction.startWorldY;
            const firstId = Object.keys(interaction.initialPositions)[0];
            const firstObj = firstId ? doc.objects[firstId] : null;
            let adjDx = rawDx;
            let adjDy = rawDy;

            if (firstObj) {
                const init = interaction.initialPositions[firstId];
                const candidateX = snapValue(init.x + rawDx, Boolean(doc.snapToGrid));
                const candidateY = snapValue(init.y + rawDy, Boolean(doc.snapToGrid));
                const others = objectsList.filter(o => !interaction.initialPositions[o.id]);
                const align = computeAlignmentGuides(
                    { x: candidateX, y: candidateY, width: firstObj.width, height: firstObj.height },
                    others
                );

                adjDx = candidateX - init.x + align.dx;
                adjDy = candidateY - init.y + align.dy;
                setGuides(align.guides);
            }

            const ops: WhiteboardOperation[] = [];

            for (const [ id, orig ] of Object.entries(interaction.initialPositions)) {
                const obj = doc.objects[id];

                if (!obj) continue;
                const nx = orig.x + adjDx;
                const ny = orig.y + adjDy;
                const fields: Partial<WhiteboardObject> = { x: nx, y: ny };

                if ((obj.type === 'pen' || obj.type === 'highlighter') && obj.points) {
                    const deltaX = nx - obj.x;
                    const deltaY = ny - obj.y;

                    fields.points = obj.points.map((p: WhiteboardPoint) => ({
                        ...p,
                        x: p.x + deltaX,
                        y: p.y + deltaY
                    }));
                }

                ops.push({
                    opId: uuidv4(),
                    type: 'patch_object',
                    objectId: id,
                    fields,
                    hlc: nextHlc(actorId)
                });
            }
            if (ops.length) onCommitOps(ops, false);

            return;
        }

        if (interaction.type === 'resize') {
            const dx = pt.x - interaction.startWorldX;
            const dy = pt.y - interaction.startWorldY;
            const { handle, orig, objectId } = interaction;
            let { x, y, width, height } = orig;

            if (handle.includes('e')) width = Math.max(30, orig.width + dx);
            if (handle.includes('s')) height = Math.max(30, orig.height + dy);
            if (handle.includes('w')) {
                width = Math.max(30, orig.width - dx);
                x = orig.x + (orig.width - width);
            }
            if (handle.includes('n')) {
                height = Math.max(30, orig.height - dy);
                y = orig.y + (orig.height - height);
            }
            onCommitOps([ {
                opId: uuidv4(),
                type: 'patch_object',
                objectId,
                fields: { x, y, width, height },
                hlc: nextHlc(actorId)
            } ], false);

            return;
        }

        if (interaction.type === 'rotate') {
            const angle = Math.round((Math.atan2(pt.y - interaction.centerY, pt.x - interaction.centerX) * 180) / Math.PI + 90);

            onCommitOps([ {
                opId: uuidv4(),
                type: 'patch_object',
                objectId: interaction.objectId,
                fields: { rotation: angle },
                hlc: nextHlc(actorId)
            } ], false);
        }
    };

    const handlePointerUp = () => {
        setGuides([]);

        if (interaction.type === 'draw') {
            if (interaction.points.length >= 1) {
                const isHighlighter = interaction.tool === 'highlighter';
                const strokeWidth = isHighlighter ? toolSettings.highlighterWidth : toolSettings.strokeWidth;
                const bounds = computePointsBounds(interaction.points);
                const hlc = nextHlc(actorId);
                const obj: WhiteboardObject = {
                    id: uuidv4(),
                    type: interaction.tool,
                    x: bounds.x,
                    y: bounds.y,
                    width: bounds.width,
                    height: bounds.height,
                    points: interaction.points,
                    style: {
                        stroke: isHighlighter ? '#fde047' : toolSettings.strokeColor,
                        strokeWidth,
                        opacity: isHighlighter ? toolSettings.highlighterOpacity : 1
                    },
                    createdBy: actorId,
                    createdByName: actorName,
                    updatedBy: actorId,
                    createdAt: hlc.ts,
                    updatedAt: hlc.ts,
                    deletedAt: null,
                    _hlc: hlc
                };

                onCommitOps([ { opId: uuidv4(), type: 'upsert_object', objectId: obj.id, object: obj, hlc } ], true);
            }
        } else if (interaction.type === 'create_drag') {
            const minX = Math.min(interaction.startX, interaction.x);
            const minY = Math.min(interaction.startY, interaction.y);
            const w = Math.abs(interaction.x - interaction.startX);
            const h = Math.abs(interaction.y - interaction.startY);

            createNewObjectAt(
                interaction.tool,
                w < 12 ? interaction.startX : minX,
                h < 12 ? interaction.startY : minY,
                w < 12 ? undefined : w,
                h < 12 ? undefined : h
            );
        } else if (interaction.type === 'connector') {
            const hlc = nextHlc(actorId);
            const id = uuidv4();
            const connObj: WhiteboardObject = {
                id,
                type: 'connector',
                x: Math.min(interaction.startX, interaction.x2),
                y: Math.min(interaction.startY, interaction.y2),
                width: Math.max(10, Math.abs(interaction.x2 - interaction.startX)),
                height: Math.max(10, Math.abs(interaction.y2 - interaction.startY)),
                data: {
                    fromId: interaction.fromId,
                    toId: interaction.toId,
                    x1: interaction.startX,
                    y1: interaction.startY,
                    x2: interaction.x2,
                    y2: interaction.y2,
                    arrowEnd: true,
                    label: ''
                },
                style: { stroke: toolSettings.strokeColor, strokeWidth: 2 },
                createdBy: actorId,
                createdByName: actorName,
                updatedBy: actorId,
                createdAt: hlc.ts,
                updatedAt: hlc.ts,
                deletedAt: null,
                _hlc: hlc
            };

            onCommitOps([ { opId: uuidv4(), type: 'upsert_object', objectId: id, object: connObj, hlc } ], true);
            dispatch(setSelection([ id ]));
            dispatch(setActiveTool('select'));
        } else if (interaction.type === 'marquee') {
            const x1 = Math.min(interaction.startX, interaction.curX);
            const y1 = Math.min(interaction.startY, interaction.curY);
            const x2 = Math.max(interaction.startX, interaction.curX);
            const y2 = Math.max(interaction.startY, interaction.curY);

            if (x2 - x1 > 6 || y2 - y1 > 6) {
                const hitIds = objectsList
                    .filter(o => o.type !== 'connector' && o.x + o.width >= x1 && o.x <= x2 && o.y + o.height >= y1 && o.y <= y2)
                    .map(o => o.id);

                dispatch(setSelection(hitIds));
            }
        }

        setInteraction({ type: 'none' });
    };

    const handleTextCommit = (obj: WhiteboardObject, newText: string) => {
        setEditingId(null);
        if (!canEdit) return;
        const hlc = nextHlc(actorId);

        if (obj.type === 'connector') {
            onCommitOps([ {
                opId: uuidv4(),
                type: 'patch_object',
                objectId: obj.id,
                fields: { data: { ...(obj.data || {}), label: newText } },
                hlc
            } ], true);

            return;
        }
        if (obj.type === 'text' && !newText.trim()) {
            onCommitOps([ {
                opId: uuidv4(),
                type: 'delete_object',
                objectId: obj.id,
                hlc
            } ], false);
            dispatch(setSelection([]));

            return;
        }
        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_object',
            objectId: obj.id,
            fields: { text: newText },
            hlc
        } ], true);
    };

    const handleDeleteSelected = useCallback(() => {
        if (!canEdit || selectedIds.length === 0) return;
        const ops: WhiteboardOperation[] = selectedIds.map((id: string) => ({
            opId: uuidv4(),
            type: 'delete_object',
            objectId: id,
            hlc: nextHlc(actorId)
        }));

        onCommitOps(ops, true);
        dispatch(setSelection([]));
    }, [ actorId, canEdit, dispatch, onCommitOps, selectedIds ]);

    const handleDuplicateSelected = useCallback(() => {
        if (!canEdit || selectedObjects.length === 0) return;
        const ops: WhiteboardOperation[] = [];
        const newIds: string[] = [];

        for (const obj of selectedObjects) {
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
                    points: obj.points ? obj.points.map(p => ({ ...p, x: p.x + 28, y: p.y + 28 })) : undefined,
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
        onCommitOps(ops, true);
        dispatch(setSelection(newIds));
    }, [ actorId, actorName, canEdit, dispatch, onCommitOps, selectedObjects ]);

    const handleGroupSelected = useCallback(() => {
        if (!canEdit || selectedObjects.length < 2) return;
        const allSameGroup = selectedObjects.every(o => o.groupId && o.groupId === selectedObjects[0].groupId);
        const nextGroup = allSameGroup ? null : uuidv4();
        const ops: WhiteboardOperation[] = selectedObjects.map(o => ({
            opId: uuidv4(),
            type: 'patch_object',
            objectId: o.id,
            fields: { groupId: nextGroup },
            hlc: nextHlc(actorId)
        }));

        onCommitOps(ops, true);
    }, [ actorId, canEdit, onCommitOps, selectedObjects ]);

    const handleAddMindMapBranch = (parent: WhiteboardObject, mode: 'child' | 'sibling') => {
        if (!canEdit) return;
        const targetParentId = mode === 'child' ? parent.id : (parent.data?.parentId || parent.id);
        const targetParent = doc.objects[targetParentId] || parent;
        const rootId = targetParent.data?.rootId || targetParent.id;
        const hlc = nextHlc(actorId);
        const newId = uuidv4();
        const newNode: WhiteboardObject = {
            id: newId,
            type: 'mindmap_node',
            x: targetParent.x + targetParent.width + 80,
            y: targetParent.y + (mode === 'sibling' ? 76 : 0),
            width: 170,
            height: 50,
            text: 'New Idea',
            data: { rootId, parentId: targetParent.id, collapsed: false },
            style: { fill: '#eff6ff', stroke: '#3b82f6', strokeWidth: 2, textColor: '#1e3a8a', fontSize: 14, fontWeight: 'semibold' },
            createdBy: actorId,
            createdByName: actorName,
            updatedBy: actorId,
            createdAt: hlc.ts,
            updatedAt: hlc.ts,
            deletedAt: null,
            _hlc: hlc
        };
        const connId = uuidv4();
        const connObj: WhiteboardObject = {
            id: connId,
            type: 'connector',
            x: 0, y: 0, width: 10, height: 10,
            data: { fromId: targetParent.id, toId: newId, curved: true, arrowEnd: false },
            style: { stroke: '#3b82f6', strokeWidth: 2 },
            createdBy: actorId,
            createdByName: actorName,
            updatedBy: actorId,
            createdAt: hlc.ts,
            updatedAt: hlc.ts,
            deletedAt: null,
            _hlc: hlc
        };

        onCommitOps([
            { opId: uuidv4(), type: 'upsert_object', objectId: newId, object: newNode, hlc },
            { opId: uuidv4(), type: 'upsert_object', objectId: connId, object: connObj, hlc }
        ], true);
        dispatch(setSelection([ newId ]));
        setEditingId(newId);
    };

    const handleToggleMindMapCollapse = (node: WhiteboardObject) => {
        if (!canEdit) return;
        const hlc = nextHlc(actorId);

        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_object',
            objectId: node.id,
            fields: { data: { ...(node.data || {}), collapsed: !node.data?.collapsed } },
            hlc
        } ], true);
    };

    const handleLayoutMindMap = (rootId: string, dir: MindMapLayoutDirection) => {
        if (!canEdit) return;
        const positions = computeMindMapLayoutPositions(rootId, doc.objects, dir);
        const ops: WhiteboardOperation[] = [];

        for (const [ id, pos ] of Object.entries(positions)) {
            const obj = doc.objects[id];

            if (!obj) continue;
            const hlc = nextHlc(actorId);

            ops.push({
                opId: uuidv4(),
                type: 'patch_object',
                objectId: id,
                fields: {
                    x: pos.x,
                    y: pos.y,
                    ...(id === rootId ? { data: { ...(obj.data || {}), layout: dir } } : {})
                },
                hlc
            });
        }
        if (ops.length) onCommitOps(ops, true);
    };

    // Hide children of collapsed mind-map nodes
    const hiddenMindMapIds = useMemo(() => {
        const hidden = new Set<string>();
        const collapsedParents = new Set(
            objectsList.filter(o => o.type === 'mindmap_node' && o.data?.collapsed).map(o => o.id)
        );

        let changed = true;

        while (changed) {
            changed = false;
            for (const o of objectsList) {
                if (o.type === 'mindmap_node' && !hidden.has(o.id) && o.data?.parentId) {
                    if (collapsedParents.has(o.data.parentId) || hidden.has(o.data.parentId)) {
                        hidden.add(o.id);
                        changed = true;
                    }
                }
            }
        }

        return hidden;
    }, [ objectsList ]);

    // Single selection resize/rotate box
    const singleSelected = selectedObjects.length === 1 && selectedObjects[0].type !== 'connector'
        ? selectedObjects[0]
        : null;

    // Background grid CSS
    const gridSize = 24 * camera.zoom;
    const gridStyle: React.CSSProperties = useMemo(() => {
        const bg = doc.backgroundColor || '#f8fafc';

        if (doc.gridMode === 'none') {
            return { backgroundColor: bg };
        }
        if (doc.gridMode === 'lines') {
            return {
                backgroundColor: bg,
                backgroundImage: 'linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)',
                backgroundSize: `${gridSize}px ${gridSize}px`,
                backgroundPosition: `${camera.x}px ${camera.y}px`
            };
        }

        return {
            backgroundColor: bg,
            backgroundImage: 'radial-gradient(circle, rgba(100,116,139,0.28) 1.25px, transparent 1.25px)',
            backgroundSize: `${gridSize}px ${gridSize}px`,
            backgroundPosition: `${camera.x}px ${camera.y}px`
        };
    }, [ camera.x, camera.y, doc.backgroundColor, doc.gridMode, gridSize ]);

    const cursorStyle = activeTool === 'hand' || spaceHeld
        ? (interaction.type === 'pan' ? 'grabbing' : 'grab')
        : activeTool === 'select'
            ? 'default'
            : 'crosshair';

    return (
        <div
            className = 'wb-canvas-viewport'
            onPointerDown = { handleCanvasPointerDown }
            onPointerLeave = { () => onSendCursor(null, selectedIds, null) }
            onPointerMove = { handlePointerMove }
            onPointerUp = { handlePointerUp }
            onWheel = { handleWheel }
            ref = { containerRef }
            style = {{ ...gridStyle, cursor: cursorStyle }}>
            {/* Empty Onboarding State */}
            {objectsList.length === 0 && (
                <div
                    className = 'wb-empty-state'
                    onPointerDown = { e => e.stopPropagation() }>
                    <div className = 'wb-empty-card'>
                        <h3>Start with an idea</h3>
                        <p>Start with an idea. Add notes, draw connections and collaborate.</p>
                        {canEdit && (
                            <div className = 'wb-empty-actions'>
                                <button
                                    onClick = { () => createNewObjectAt('sticky', 260, 180) }
                                    type = 'button'>
                                    + Sticky Note
                                </button>
                                <button
                                    onClick = { () => createNewObjectAt('text', 260, 180) }
                                    type = 'button'>
                                    + Text
                                </button>
                                <button
                                    onClick = { () => createNewObjectAt('rounded_rect', 260, 180) }
                                    type = 'button'>
                                    + Shape
                                </button>
                                <button
                                    className = 'primary'
                                    onClick = { onOpenTemplates }
                                    type = 'button'>
                                    Browse Templates
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* World Space Layer */}
            <div
                className = 'wb-world-layer'
                style = {{
                    transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`
                }}>
                {objectsList.map(obj => {
                    if (hiddenMindMapIds.has(obj.id)) return null;
                    if (obj.type === 'connector' && (hiddenMindMapIds.has(obj.data?.fromId) || hiddenMindMapIds.has(obj.data?.toId))) {
                        return null;
                    }
                    const remoteSelector = collaborators.find(
                        (c: any) => c.userId !== actorId && Array.isArray(c.selectedIds) && c.selectedIds.includes(obj.id)
                    );

                    return (
                        <ObjectNodeRenderer
                            actorId = { actorId }
                            allObjects = { doc.objects }
                            canEdit = { canEdit }
                            commentCount = { commentCountsByObject[obj.id] || 0 }
                            isEditing = { editingId === obj.id }
                            isSelected = { selectedIds.includes(obj.id) }
                            key = { obj.id }
                            object = { obj }
                            onAddMindMapBranch = { handleAddMindMapBranch }
                            onCommitOps = { onCommitOps }
                            onOpenCommentsForObject = { oid => onOpenComments(oid) }
                            onPointerDown = { handleObjectPointerDown }
                            onStartEdit = { o => setEditingId(o.id) }
                            onTextCommit = { handleTextCommit }
                            onToggleMindMapCollapse = { handleToggleMindMapCollapse }
                            remoteSelectionColor = { remoteSelector?.color } />
                    );
                })}

                {/* Live Freehand Stroke Preview */}
                {interaction.type === 'draw' && (
                    <svg className = 'wb-live-overlay-svg'>
                        <path
                            d = { buildFreehandOutlinePath(
                                interaction.points,
                                interaction.tool === 'highlighter' ? toolSettings.highlighterWidth : toolSettings.strokeWidth,
                                interaction.tool === 'highlighter'
                            ) }
                            fill = { interaction.tool === 'highlighter' ? '#fde047' : toolSettings.strokeColor }
                            fillOpacity = { interaction.tool === 'highlighter' ? toolSettings.highlighterOpacity : 1 } />
                    </svg>
                )}

                {/* Live Connector Preview */}
                {interaction.type === 'connector' && (
                    <svg className = 'wb-live-overlay-svg'>
                        <line
                            stroke = '#2563eb'
                            strokeDasharray = '6 4'
                            strokeWidth = '2'
                            x1 = { interaction.startX }
                            x2 = { interaction.x2 }
                            y1 = { interaction.startY }
                            y2 = { interaction.y2 } />
                    </svg>
                )}

                {/* Drag-to-Create Preview */}
                {interaction.type === 'create_drag' && (
                    <div
                        className = 'wb-marquee-box'
                        style = {{
                            left: Math.min(interaction.startX, interaction.x),
                            top: Math.min(interaction.startY, interaction.y),
                            width: Math.abs(interaction.x - interaction.startX),
                            height: Math.abs(interaction.y - interaction.startY)
                        }} />
                )}

                {/* Marquee Box */}
                {interaction.type === 'marquee' && (
                    <div
                        className = 'wb-marquee-box'
                        style = {{
                            left: Math.min(interaction.startX, interaction.curX),
                            top: Math.min(interaction.startY, interaction.curY),
                            width: Math.abs(interaction.curX - interaction.startX),
                            height: Math.abs(interaction.curY - interaction.startY)
                        }} />
                )}

                {/* Smart Alignment Guides */}
                {guides.map((g, i) => (
                    <div
                        className = { `wb-align-guide ${g.orientation}` }
                        key = { i }
                        style = { g.orientation === 'vertical'
                            ? { left: g.position, top: -50000, height: 100000, width: 1 }
                            : { top: g.position, left: -50000, width: 100000, height: 1 } } />
                ))}

                {/* Single Object Resize & Rotate Handles (hidden while actively editing text) */}
                {singleSelected && canEdit && !singleSelected.locked && editingId !== singleSelected.id && (
                    <div
                        className = 'wb-selection-box'
                        style = {{
                            left: singleSelected.x,
                            top: singleSelected.y,
                            width: singleSelected.width,
                            height: singleSelected.height,
                            transform: singleSelected.rotation ? `rotate(${singleSelected.rotation}deg)` : undefined
                        }}>
                        <div
                            className = 'wb-rotate-handle'
                            onPointerDown = { e => {
                                e.stopPropagation();
                                setInteraction({
                                    type: 'rotate',
                                    objectId: singleSelected.id,
                                    centerX: singleSelected.x + singleSelected.width / 2,
                                    centerY: singleSelected.y + singleSelected.height / 2
                                });
                            } }
                            title = 'Rotate' />
                        {[ 'nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w' ].map(h => (
                            <div
                                className = { `wb-resize-handle handle-${h}` }
                                key = { h }
                                onPointerDown = { e => {
                                    e.stopPropagation();
                                    const pt = screenToWorld(e.clientX, e.clientY);

                                    setInteraction({
                                        type: 'resize',
                                        handle: h,
                                        objectId: singleSelected.id,
                                        startWorldX: pt.x,
                                        startWorldY: pt.y,
                                        orig: {
                                            x: singleSelected.x,
                                            y: singleSelected.y,
                                            width: singleSelected.width,
                                            height: singleSelected.height
                                        }
                                    });
                                } } />
                        ))}
                    </div>
                )}

                {/* Canvas Comment Pins (unattached to specific object) */}
                {(comments as WhiteboardComment[])
                    .filter(c => !c.parentId && !c.resolved && !c.objectId)
                    .map(c => (
                        <button
                            className = 'wb-canvas-comment-pin'
                            key = { c.id }
                            onClick = { e => {
                                e.stopPropagation();
                                onOpenComments(null);
                            } }
                            onPointerDown = { e => e.stopPropagation() }
                            style = {{ left: c.x, top: c.y }}
                            title = { `${c.authorName}: ${c.body}` }
                            type = 'button'>
                            💬
                        </button>
                    ))}

                {/* Remote Collaborator Cursors */}
                {collaborators
                    .filter((c: any) => c.userId !== actorId && c.cursor)
                    .map((c: any) => (
                        <div
                            className = 'wb-remote-cursor'
                            key = { c.socketId }
                            style = {{
                                left: c.cursor.x,
                                top: c.cursor.y
                            }}>
                            <svg
                                height = '20'
                                viewBox = '0 0 18 20'
                                width = '18'>
                                <path
                                    d = 'M1 1 L1 16 L5.5 12 L9.5 19 L11.8 17.8 L7.8 10.8 L14 10.5 Z'
                                    fill = { c.color || '#2563eb' }
                                    stroke = '#ffffff'
                                    strokeWidth = '1.5' />
                            </svg>
                            <span
                                className = 'wb-remote-cursor-label'
                                style = {{ backgroundColor: c.color || '#2563eb' }}>
                                {c.name}
                            </span>
                        </div>
                    ))}
            </div>

            {/* Selection Floating Inspector Bar */}
            {selectedObjects.length > 0 && (
                <ContextInspectorBar
                    actorId = { actorId }
                    canEdit = { canEdit }
                    onAddComment = { obj => onOpenComments(obj.id, { x: obj.x + obj.width / 2, y: obj.y }) }
                    onCommitOps = { onCommitOps }
                    onDeleteSelected = { handleDeleteSelected }
                    onDuplicateSelected = { handleDuplicateSelected }
                    onGroupSelected = { handleGroupSelected }
                    onLayoutMindMap = { handleLayoutMindMap }
                    selectedObjects = { selectedObjects } />
            )}
        </div>
    );
};
