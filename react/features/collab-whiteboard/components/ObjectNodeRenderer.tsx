/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles, react-native/no-color-literals */
import React from 'react';

import {
    buildFreehandOutlinePath,
    resolveConnectorEndpoints
} from '../geometry';
import { WhiteboardObject, WhiteboardOperation } from '../types';

import { DataTableWidget } from './widgets/DataTableWidget';
import { KanbanWidget } from './widgets/KanbanWidget';
import { TimelineWidget } from './widgets/TimelineWidget';

interface IObjectNodeRendererProps {
    actorId: string;
    allObjects: Record<string, WhiteboardObject>;
    canEdit: boolean;
    commentCount: number;
    isEditing: boolean;
    isSelected: boolean;
    object: WhiteboardObject;
    onAddMindMapBranch?: (parent: WhiteboardObject, mode: 'child' | 'sibling') => void;
    onCommitOps: (ops: WhiteboardOperation[]) => void;
    onOpenCommentsForObject?: (objectId: string) => void;
    onPointerDown: (e: React.PointerEvent, obj: WhiteboardObject) => void;
    onStartEdit: (obj: WhiteboardObject) => void;
    onTextCommit: (obj: WhiteboardObject, newText: string) => void;
    onToggleMindMapCollapse?: (node: WhiteboardObject) => void;
    remoteSelectionColor?: string;
}

export const ObjectNodeRenderer: React.FC<IObjectNodeRendererProps> = ({
    actorId,
    allObjects,
    canEdit,
    commentCount,
    isEditing,
    isSelected,
    object,
    onAddMindMapBranch,
    onCommitOps,
    onOpenCommentsForObject,
    onPointerDown,
    onStartEdit,
    onTextCommit,
    onToggleMindMapCollapse,
    remoteSelectionColor
}) => {
    if (object.deletedAt) return null;

    // Freehand pen or highlighter stroke rendered in SVG wrapper at exact point coords
    if (object.type === 'pen' || object.type === 'highlighter') {
        const isHighlighter = object.type === 'highlighter';
        const strokeWidth = object.style?.strokeWidth || (isHighlighter ? 22 : 3);
        const pathData = buildFreehandOutlinePath(object.points || [], strokeWidth, isHighlighter);
        const color = object.style?.stroke || (isHighlighter ? '#fde047' : '#0f172a');
        const opacity = object.style?.opacity ?? (isHighlighter ? 0.42 : 1);

        return (
            <div
                className = { `wb-object wb-stroke-object ${isSelected ? 'selected' : ''}` }
                onPointerDown = { e => onPointerDown(e, object) }
                style = {{
                    left: object.x,
                    top: object.y,
                    width: Math.max(4, object.width),
                    height: Math.max(4, object.height),
                    zIndex: object.zIndex || 1,
                    transform: object.rotation ? `rotate(${object.rotation}deg)` : undefined
                }}>
                <svg
                    style = {{
                        overflow: 'visible',
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none'
                    }}>
                    <path
                        d = { pathData }
                        fill = { color }
                        fillOpacity = { opacity }
                        transform = { `translate(${-object.x}, ${-object.y})` } />
                </svg>
            </div>
        );
    }

    // Connectors (flowchart & mind map links)
    if (object.type === 'connector') {
        const { x1, y1, x2, y2 } = resolveConnectorEndpoints(object, allObjects);
        const minX = Math.min(x1, x2) - 20;
        const minY = Math.min(y1, y2) - 20;
        const w = Math.max(40, Math.abs(x2 - x1) + 40);
        const h = Math.max(40, Math.abs(y2 - y1) + 40);
        const lx1 = x1 - minX;
        const ly1 = y1 - minY;
        const lx2 = x2 - minX;
        const ly2 = y2 - minY;
        const color = object.style?.stroke || '#475569';
        const sw = object.style?.strokeWidth || 2;
        const curved = Boolean(object.data?.curved);
        const arrowEnd = object.data?.arrowEnd !== false;
        const arrowStart = Boolean(object.data?.arrowStart);
        const label = object.data?.label || object.text || '';
        const midX = (lx1 + lx2) / 2;
        const midY = (ly1 + ly2) / 2;

        const pathD = curved
            ? `M ${lx1} ${ly1} C ${(lx1 + lx2) / 2} ${ly1}, ${(lx1 + lx2) / 2} ${ly2}, ${lx2} ${ly2}`
            : `M ${lx1} ${ly1} L ${lx2} ${ly2}`;

        return (
            <div
                className = { `wb-object wb-connector-object ${isSelected ? 'selected' : ''}` }
                onDoubleClick = { e => {
                    e.stopPropagation();
                    if (canEdit) onStartEdit(object);
                } }
                onPointerDown = { e => onPointerDown(e, object) }
                style = {{
                    left: minX,
                    top: minY,
                    width: w,
                    height: h,
                    zIndex: 0,
                    pointerEvents: 'none'
                }}>
                <svg style = {{ width: '100%', height: '100%', overflow: 'visible' }}>
                    <defs>
                        <marker
                            id = { `arrow-end-${object.id}` }
                            markerHeight = '8'
                            markerWidth = '8'
                            orient = 'auto-start-reverse'
                            refX = '7'
                            refY = '4'>
                            <path
                                d = 'M 0 0 L 8 4 L 0 8 z'
                                fill = { color } />
                        </marker>
                    </defs>
                    <path
                        d = { pathD }
                        fill = 'none'
                        markerEnd = { arrowEnd ? `url(#arrow-end-${object.id})` : undefined }
                        markerStart = { arrowStart ? `url(#arrow-end-${object.id})` : undefined }
                        stroke = { color }
                        strokeDasharray = { object.style?.strokeStyle === 'dashed' ? '6 4' : undefined }
                        strokeWidth = { sw }
                        style = {{ pointerEvents: 'stroke', cursor: 'pointer' }} />
                    <path
                        d = { pathD }
                        fill = 'none'
                        stroke = 'transparent'
                        strokeWidth = { 16 }
                        style = {{ pointerEvents: 'stroke', cursor: 'pointer' }} />
                </svg>
                {(label || isEditing) && (
                    <div
                        className = 'wb-connector-label'
                        style = {{ left: midX, top: midY, pointerEvents: 'auto' }}>
                        {isEditing ? (
                            <input
                                autoFocus = { true }
                                defaultValue = { label }
                                onBlur = { e => onTextCommit(object, e.target.value) }
                                onKeyDown = { e => {
                                    if (e.key === 'Enter') onTextCommit(object, (e.target as HTMLInputElement).value);
                                    if (e.key === 'Escape') onTextCommit(object, label);
                                } }
                                onPointerDown = { e => e.stopPropagation() } />
                        ) : (
                            <span>{label}</span>
                        )}
                    </div>
                )}
            </div>
        );
    }

    const commonStyle: React.CSSProperties = {
        left: object.x,
        top: object.y,
        width: object.width,
        height: object.height,
        zIndex: object.zIndex || 1,
        transform: object.rotation ? `rotate(${object.rotation}deg)` : undefined,
        outline: remoteSelectionColor ? `2px solid ${remoteSelectionColor}` : undefined
    };

    // Productivity Widgets
    if (object.type === 'table') {
        return (
            <div
                className = { `wb-object wb-widget-frame ${isSelected ? 'selected' : ''}` }
                onPointerDown = { e => onPointerDown(e, object) }
                style = { commonStyle }>
                <DataTableWidget
                    actorId = { actorId }
                    canEdit = { canEdit }
                    object = { object }
                    onCommitOps = { onCommitOps } />
            </div>
        );
    }

    if (object.type === 'kanban') {
        return (
            <div
                className = { `wb-object wb-widget-frame ${isSelected ? 'selected' : ''}` }
                onPointerDown = { e => onPointerDown(e, object) }
                style = { commonStyle }>
                <KanbanWidget
                    actorId = { actorId }
                    canEdit = { canEdit }
                    object = { object }
                    onCommitOps = { onCommitOps } />
            </div>
        );
    }

    if (object.type === 'timeline') {
        return (
            <div
                className = { `wb-object wb-widget-frame ${isSelected ? 'selected' : ''}` }
                onPointerDown = { e => onPointerDown(e, object) }
                style = { commonStyle }>
                <TimelineWidget
                    actorId = { actorId }
                    canEdit = { canEdit }
                    object = { object }
                    onCommitOps = { onCommitOps } />
            </div>
        );
    }

    // Sticky Note
    if (object.type === 'sticky') {
        const bg = object.style?.fill || '#fef08a';
        const fg = object.style?.textColor || '#422006';

        return (
            <div
                className = { `wb-object wb-sticky-note ${isSelected ? 'selected' : ''}` }
                onDoubleClick = { e => {
                    e.stopPropagation();
                    if (canEdit) onStartEdit(object);
                } }
                onPointerDown = { e => onPointerDown(e, object) }
                style = {{
                    ...commonStyle,
                    backgroundColor: bg,
                    color: fg,
                    fontSize: object.style?.fontSize || 15,
                    fontWeight: object.style?.fontWeight || 'normal',
                    textAlign: object.style?.textAlign || 'left'
                }}>
                {isEditing ? (
                    <textarea
                        autoFocus = { true }
                        className = 'wb-inline-textarea'
                        defaultValue = { object.text || '' }
                        onBlur = { e => onTextCommit(object, e.target.value) }
                        onKeyDown = { e => {
                            if (e.key === 'Escape') onTextCommit(object, object.text || '');
                        } }
                        onPointerDown = { e => e.stopPropagation() }
                        style = {{ color: fg, fontSize: object.style?.fontSize || 15 }} />
                ) : (
                    <div className = 'wb-sticky-text'>
                        {object.text || (canEdit ? 'Double-click to type...' : '')}
                    </div>
                )}
                {object.createdByName && (
                    <div className = 'wb-sticky-author'>{object.createdByName}</div>
                )}
                {commentCount > 0 && (
                    <button
                        className = 'wb-object-comment-badge'
                        onClick = { e => {
                            e.stopPropagation();
                            onOpenCommentsForObject?.(object.id);
                        } }
                        type = 'button'>
                        💬 {commentCount}
                    </button>
                )}
            </div>
        );
    }

    // Plain Text Object
    if (object.type === 'text') {
        const fontSize = object.style?.fontSize || 24;

        return (
            <div
                className = { `wb-object wb-text-object ${isSelected && !isEditing ? 'selected' : ''} ${isEditing ? 'editing' : ''}` }
                onDoubleClick = { e => {
                    e.stopPropagation();
                    if (canEdit) onStartEdit(object);
                } }
                onPointerDown = { e => onPointerDown(e, object) }
                style = {{
                    ...commonStyle,
                    color: object.style?.textColor || '#0f172a',
                    fontSize,
                    fontWeight: object.style?.fontWeight || 'normal',
                    textAlign: object.style?.textAlign || 'left'
                }}>
                {isEditing ? (
                    <textarea
                        autoFocus = { true }
                        className = 'wb-inline-textarea'
                        defaultValue = { object.text || '' }
                        onBlur = { e => onTextCommit(object, e.target.value) }
                        onInput = { e => {
                            const el = e.currentTarget;

                            el.style.height = 'auto';
                            el.style.height = `${el.scrollHeight}px`;
                        } }
                        onKeyDown = { e => {
                            if (e.key === 'Escape') onTextCommit(object, object.text || '');
                        } }
                        onPointerDown = { e => e.stopPropagation() }
                        style = {{
                            color: object.style?.textColor || '#0f172a',
                            fontSize,
                            fontWeight: object.style?.fontWeight || 'normal',
                            textAlign: object.style?.textAlign || 'left'
                        }} />
                ) : (
                    <div className = 'wb-text-content'>{object.text || ''}</div>
                )}
            </div>
        );
    }

    // Shapes, Diagram Nodes & Mind Map Nodes
    const fill = object.style?.fill || '#ffffff';
    const stroke = object.style?.stroke || '#1e293b';
    const strokeWidth = object.style?.strokeWidth ?? 2;
    const strokeDash = object.style?.strokeStyle === 'dashed'
        ? '8 5'
        : object.style?.strokeStyle === 'dotted' ? '2 4' : undefined;
    const textColor = object.style?.textColor || '#0f172a';

    const renderShapeSvg = () => {
        const w = Math.max(10, object.width);
        const h = Math.max(10, object.height);
        const pad = strokeWidth;
        const shapeKind = object.type === 'diagram_node' ? (object.data?.shape || 'process') : object.type;

        if (shapeKind === 'line' || shapeKind === 'arrow' || shapeKind === 'double_arrow') {
            const x1 = object.data?.x1 ?? 0;
            const y1 = object.data?.y1 ?? h / 2;
            const x2 = object.data?.x2 ?? w;
            const y2 = object.data?.y2 ?? h / 2;

            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <defs>
                        <marker
                            id = { `sh-end-${object.id}` }
                            markerHeight = '8'
                            markerWidth = '8'
                            orient = 'auto-start-reverse'
                            refX = '7'
                            refY = '4'>
                            <path
                                d = 'M 0 0 L 8 4 L 0 8 z'
                                fill = { stroke } />
                        </marker>
                    </defs>
                    <line
                        markerEnd = { shapeKind !== 'line' ? `url(#sh-end-${object.id})` : undefined }
                        markerStart = { shapeKind === 'double_arrow' ? `url(#sh-end-${object.id})` : undefined }
                        stroke = { stroke }
                        strokeDasharray = { strokeDash }
                        strokeLinecap = 'round'
                        strokeWidth = { strokeWidth }
                        x1 = { x1 }
                        x2 = { x2 }
                        y1 = { y1 }
                        y2 = { y2 } />
                </svg>
            );
        }

        if (shapeKind === 'circle' || shapeKind === 'ellipse') {
            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <ellipse
                        cx = { w / 2 }
                        cy = { h / 2 }
                        fill = { fill }
                        rx = { Math.max(2, w / 2 - pad) }
                        ry = { Math.max(2, h / 2 - pad) }
                        stroke = { stroke }
                        strokeDasharray = { strokeDash }
                        strokeWidth = { strokeWidth } />
                </svg>
            );
        }

        if (shapeKind === 'triangle') {
            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <polygon
                        fill = { fill }
                        points = { `${w / 2},${pad} ${w - pad},${h - pad} ${pad},${h - pad}` }
                        stroke = { stroke }
                        strokeDasharray = { strokeDash }
                        strokeWidth = { strokeWidth } />
                </svg>
            );
        }

        if (shapeKind === 'diamond' || shapeKind === 'decision') {
            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <polygon
                        fill = { fill }
                        points = { `${w / 2},${pad} ${w - pad},${h / 2} ${w / 2},${h - pad} ${pad},${h / 2}` }
                        stroke = { stroke }
                        strokeDasharray = { strokeDash }
                        strokeWidth = { strokeWidth } />
                </svg>
            );
        }

        if (shapeKind === 'polygon') {
            const sides = object.style?.sides || 6;
            const cx = w / 2;
            const cy = h / 2;
            const rx = Math.max(2, w / 2 - pad);
            const ry = Math.max(2, h / 2 - pad);
            const pts = Array.from({ length: sides }, (_, i) => {
                const a = (Math.PI * 2 * i) / sides - Math.PI / 2;

                return `${cx + rx * Math.cos(a)},${cy + ry * Math.sin(a)}`;
            }).join(' ');

            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <polygon
                        fill = { fill }
                        points = { pts }
                        stroke = { stroke }
                        strokeDasharray = { strokeDash }
                        strokeWidth = { strokeWidth } />
                </svg>
            );
        }

        if (shapeKind === 'io') {
            const skew = Math.min(24, w * 0.16);

            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <polygon
                        fill = { fill }
                        points = { `${skew},${pad} ${w - pad},${pad} ${w - skew},${h - pad} ${pad},${h - pad}` }
                        stroke = { stroke }
                        strokeDasharray = { strokeDash }
                        strokeWidth = { strokeWidth } />
                </svg>
            );
        }

        if (shapeKind === 'database') {
            const ry = Math.min(16, h * 0.18);

            return (
                <svg
                    className = 'wb-shape-svg'
                    viewBox = { `0 0 ${w} ${h}` }>
                    <path
                        d = { `M ${pad} ${ry + pad} L ${pad} ${h - ry - pad} A ${w / 2 - pad} ${ry} 0 0 0 ${w - pad} ${h - ry - pad} L ${w - pad} ${ry + pad} Z` }
                        fill = { fill }
                        stroke = { stroke }
                        strokeWidth = { strokeWidth } />
                    <ellipse
                        cx = { w / 2 }
                        cy = { ry + pad }
                        fill = { fill }
                        rx = { Math.max(2, w / 2 - pad) }
                        ry = { ry }
                        stroke = { stroke }
                        strokeWidth = { strokeWidth } />
                </svg>
            );
        }

        const rx = shapeKind === 'terminator'
            ? Math.min(h / 2, 32)
            : (shapeKind === 'rounded_rect' || object.type === 'mindmap_node' ? (object.style?.cornerRadius ?? 12) : 2);

        return (
            <svg
                className = 'wb-shape-svg'
                viewBox = { `0 0 ${w} ${h}` }>
                <rect
                    fill = { fill }
                    height = { Math.max(2, h - pad * 2) }
                    rx = { rx }
                    ry = { rx }
                    stroke = { stroke }
                    strokeDasharray = { strokeDash }
                    strokeWidth = { strokeWidth }
                    width = { Math.max(2, w - pad * 2) }
                    x = { pad }
                    y = { pad } />
            </svg>
        );
    };

    return (
        <div
            className = { `wb-object wb-shape-object ${isSelected ? 'selected' : ''}` }
            onDoubleClick = { e => {
                e.stopPropagation();
                if (canEdit) onStartEdit(object);
            } }
            onPointerDown = { e => onPointerDown(e, object) }
            style = { commonStyle }>
            {renderShapeSvg()}

            {(isEditing || object.text) && (
                <div
                    className = 'wb-shape-label'
                    style = {{
                        color: textColor,
                        fontSize: object.style?.fontSize || 15,
                        fontWeight: object.style?.fontWeight || 'normal',
                        textAlign: object.style?.textAlign || 'center'
                    }}>
                    {isEditing ? (
                        <textarea
                            autoFocus = { true }
                            className = 'wb-inline-textarea'
                            defaultValue = { object.text || '' }
                            onBlur = { e => onTextCommit(object, e.target.value) }
                            onKeyDown = { e => {
                                if (e.key === 'Escape') onTextCommit(object, object.text || '');
                            } }
                            onPointerDown = { e => e.stopPropagation() }
                            style = {{
                                color: textColor,
                                fontSize: object.style?.fontSize || 15,
                                textAlign: object.style?.textAlign || 'center'
                            }} />
                    ) : (
                        <span>{object.text}</span>
                    )}
                </div>
            )}

            {object.type === 'mindmap_node' && isSelected && canEdit && (
                <div
                    className = 'wb-mindmap-quick-actions'
                    onPointerDown = { e => e.stopPropagation() }>
                    <button
                        onClick = { () => onAddMindMapBranch?.(object, 'child') }
                        title = 'Add child branch'
                        type = 'button'>
                        + Child
                    </button>
                    {!object.data?.isRoot && (
                        <button
                            onClick = { () => onAddMindMapBranch?.(object, 'sibling') }
                            title = 'Add sibling node'
                            type = 'button'>
                            + Sibling
                        </button>
                    )}
                    <button
                        onClick = { () => onToggleMindMapCollapse?.(object) }
                        title = { object.data?.collapsed ? 'Expand branch' : 'Collapse branch' }
                        type = 'button'>
                        {object.data?.collapsed ? 'Expand' : 'Collapse'}
                    </button>
                </div>
            )}

            {commentCount > 0 && (
                <button
                    className = 'wb-object-comment-badge'
                    onClick = { e => {
                        e.stopPropagation();
                        onOpenCommentsForObject?.(object.id);
                    } }
                    type = 'button'>
                    💬 {commentCount}
                </button>
            )}
        </div>
    );
};
