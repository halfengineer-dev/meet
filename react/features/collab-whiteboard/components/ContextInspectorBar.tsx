/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles, react-native/no-color-literals */
import React from 'react';
import { v4 as uuidv4 } from 'uuid';

import {
    FILL_PALETTE,
    FONT_SIZES,
    STICKY_PALETTE,
    STROKE_PALETTE,
    STROKE_WIDTHS
} from '../constants';
import { nextHlc } from '../crdt';
import { MindMapLayoutDirection } from '../geometry';
import { WhiteboardObject, WhiteboardOperation } from '../types';

interface IContextInspectorBarProps {
    actorId: string;
    canEdit: boolean;
    onAddComment: (object: WhiteboardObject) => void;
    onCommitOps: (ops: WhiteboardOperation[]) => void;
    onDeleteSelected: () => void;
    onDuplicateSelected: () => void;
    onGroupSelected: () => void;
    onLayoutMindMap: (rootId: string, dir: MindMapLayoutDirection) => void;
    selectedObjects: WhiteboardObject[];
}

export const ContextInspectorBar: React.FC<IContextInspectorBarProps> = ({
    actorId,
    canEdit,
    onAddComment,
    onCommitOps,
    onDeleteSelected,
    onDuplicateSelected,
    onGroupSelected,
    onLayoutMindMap,
    selectedObjects
}) => {
    if (selectedObjects.length === 0) return null;
    const primary = selectedObjects[0];

    const patchSelected = (fields: Partial<WhiteboardObject>) => {
        if (!canEdit) return;
        const ops: WhiteboardOperation[] = selectedObjects.map(obj => ({
            opId: uuidv4(),
            type: 'patch_object',
            objectId: obj.id,
            fields,
            hlc: nextHlc(actorId)
        }));

        onCommitOps(ops);
    };

    return (
        <div
            className = 'wb-context-bar'
            onPointerDown = { e => e.stopPropagation() }>
            {canEdit && primary.type === 'sticky' && (
                <div className = 'wb-context-group'>
                    {STICKY_PALETTE.map(p => (
                        <button
                            aria-label = { p.name }
                            className = { `wb-swatch-btn ${primary.style?.fill === p.fill ? 'active' : ''}` }
                            key = { p.name }
                            onClick = { () => patchSelected({
                                style: { ...primary.style, fill: p.fill, stroke: p.border, textColor: p.text }
                            }) }
                            style = {{ backgroundColor: p.fill, borderColor: p.border }}
                            title = { p.name }
                            type = 'button' />
                    ))}
                </div>
            )}

            {canEdit && primary.type !== 'sticky' && (
                <>
                    <div className = 'wb-context-group'>
                        <span className = 'wb-context-label'>Stroke</span>
                        {STROKE_PALETTE.slice(0, 7).map(c => (
                            <button
                                className = { `wb-swatch-btn ${primary.style?.stroke === c ? 'active' : ''}` }
                                key = { c }
                                onClick = { () => patchSelected({ style: { ...primary.style, stroke: c } }) }
                                style = {{ backgroundColor: c }}
                                type = 'button' />
                        ))}
                    </div>

                    {![ 'pen', 'highlighter', 'text', 'connector', 'line', 'arrow', 'double_arrow' ].includes(primary.type) && (
                        <div className = 'wb-context-group'>
                            <span className = 'wb-context-label'>Fill</span>
                            {FILL_PALETTE.slice(0, 6).map(c => (
                                <button
                                    className = { `wb-swatch-btn ${primary.style?.fill === c ? 'active' : ''}` }
                                    key = { c }
                                    onClick = { () => patchSelected({ style: { ...primary.style, fill: c } }) }
                                    style = {{
                                        backgroundColor: c === 'transparent' ? '#fff' : c,
                                        backgroundImage: c === 'transparent'
                                            ? 'linear-gradient(45deg, #ef4444 45%, transparent 45%, transparent 55%, #ef4444 55%)'
                                            : undefined
                                    }}
                                    title = { c }
                                    type = 'button' />
                            ))}
                        </div>
                    )}

                    <div className = 'wb-context-group'>
                        <select
                            aria-label = 'Stroke width'
                            className = 'wb-context-select'
                            onChange = { e => patchSelected({ style: { ...primary.style, strokeWidth: Number(e.target.value) } }) }
                            value = { primary.style?.strokeWidth || 2 }>
                            {STROKE_WIDTHS.map(w => (
                                <option
                                    key = { w }
                                    value = { w }>{w}px</option>
                            ))}
                        </select>
                        <select
                            aria-label = 'Font size'
                            className = 'wb-context-select'
                            onChange = { e => patchSelected({ style: { ...primary.style, fontSize: Number(e.target.value) } }) }
                            value = { primary.style?.fontSize || 16 }>
                            {FONT_SIZES.map(s => (
                                <option
                                    key = { s }
                                    value = { s }>{s}pt</option>
                            ))}
                        </select>
                        <button
                            className = { `wb-context-btn ${primary.style?.fontWeight === 'bold' ? 'active' : ''}` }
                            onClick = { () => patchSelected({
                                style: {
                                    ...primary.style,
                                    fontWeight: primary.style?.fontWeight === 'bold' ? 'normal' : 'bold'
                                }
                            }) }
                            title = 'Bold'
                            type = 'button'>
                            B
                        </button>
                        <select
                            aria-label = 'Text align'
                            className = 'wb-context-select'
                            onChange = { e => patchSelected({
                                style: { ...primary.style, textAlign: e.target.value as any }
                            }) }
                            value = { primary.style?.textAlign || 'center' }>
                            <option value = 'left'>Left</option>
                            <option value = 'center'>Center</option>
                            <option value = 'right'>Right</option>
                        </select>
                    </div>
                </>
            )}

            {canEdit && primary.type === 'mindmap_node' && (
                <div className = 'wb-context-group'>
                    <span className = 'wb-context-label'>Layout</span>
                    <select
                        className = 'wb-context-select'
                        onChange = { e => onLayoutMindMap(
                            primary.data?.rootId || primary.id,
                            e.target.value as MindMapLayoutDirection
                        ) }
                        value = { primary.data?.layout || 'left-to-right' }>
                        <option value = 'left-to-right'>Left → Right</option>
                        <option value = 'right-to-left'>Right → Left</option>
                        <option value = 'top-to-bottom'>Top → Bottom</option>
                        <option value = 'radial'>Radial</option>
                    </select>
                </div>
            )}

            <div className = 'wb-context-group'>
                <button
                    className = 'wb-context-btn'
                    onClick = { () => onAddComment(primary) }
                    title = 'Comment on object'
                    type = 'button'>
                    💬
                </button>
                {canEdit && (
                    <>
                        {selectedObjects.length > 1 && (
                            <button
                                className = 'wb-context-btn'
                                onClick = { onGroupSelected }
                                title = 'Group / Ungroup'
                                type = 'button'>
                                Group
                            </button>
                        )}
                        <button
                            className = 'wb-context-btn'
                            onClick = { onDuplicateSelected }
                            title = 'Duplicate (Ctrl+D)'
                            type = 'button'>
                            Duplicate
                        </button>
                        <button
                            className = 'wb-context-btn danger'
                            onClick = { onDeleteSelected }
                            title = 'Delete (Del)'
                            type = 'button'>
                            Delete
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};
