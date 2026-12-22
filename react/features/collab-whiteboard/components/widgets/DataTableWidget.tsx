/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import React, { useCallback, useMemo, useState } from 'react';
import { FixedSizeList as List } from 'react-window';
import { v4 as uuidv4 } from 'uuid';

import { nextHlc } from '../../crdt';
import { WhiteboardObject, WhiteboardOperation } from '../../types';

interface IColumnDef {
    id: string;
    title: string;
    width: number;
}

interface ICellValue {
    align?: 'left' | 'center' | 'right';
    bold?: boolean;
    italic?: boolean;
    value: string;
}

interface IDataTableWidgetProps {
    actorId: string;
    canEdit: boolean;
    object: WhiteboardObject;
    onCommitOps: (ops: WhiteboardOperation[]) => void;
}

export const DataTableWidget: React.FC<IDataTableWidgetProps> = ({
    actorId,
    canEdit,
    object,
    onCommitOps
}) => {
    const columns: IColumnDef[] = useMemo(() => object.data?.columns || [
        { id: 'c1', title: 'Item', width: 200 },
        { id: 'c2', title: 'Owner', width: 150 },
        { id: 'c3', title: 'Status', width: 150 }
    ], [ object.data?.columns ]);

    const rows: string[] = useMemo(() => object.data?.rows || [ 'r1', 'r2', 'r3' ], [ object.data?.rows ]);
    const cells: Record<string, ICellValue> = useMemo(() => object.data?.cells || {}, [ object.data?.cells ]);

    const [ selectedRange, setSelectedRange ] = useState<{
        cEnd: number; cStart: number; rEnd: number; rStart: number;
    } | null>(null);
    const [ editingCell, setEditingCell ] = useState<string | null>(null);
    const [ editingColId, setEditingColId ] = useState<string | null>(null);

    const isCellSelected = (rIdx: number, cIdx: number) => {
        if (!selectedRange) return false;
        const rMin = Math.min(selectedRange.rStart, selectedRange.rEnd);
        const rMax = Math.max(selectedRange.rStart, selectedRange.rEnd);
        const cMin = Math.min(selectedRange.cStart, selectedRange.cEnd);
        const cMax = Math.max(selectedRange.cStart, selectedRange.cEnd);

        return rIdx >= rMin && rIdx <= rMax && cIdx >= cMin && cIdx <= cMax;
    };

    const updateCell = useCallback((key: string, patch: Partial<ICellValue>) => {
        if (!canEdit) return;
        const existing = cells[key] || { value: '' };
        const hlc = nextHlc(actorId);

        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_nested',
            objectId: object.id,
            nestedMapField: 'cells',
            nestedKey: key,
            nestedValue: { ...existing, ...patch },
            hlc
        } ]);
    }, [ actorId, canEdit, cells, object.id, onCommitOps ]);

    const patchData = useCallback((dataPatch: Record<string, any>) => {
        if (!canEdit) return;
        const hlc = nextHlc(actorId);

        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_object',
            objectId: object.id,
            fields: { data: { ...(object.data || {}), ...dataPatch } },
            hlc
        } ]);
    }, [ actorId, object.data, object.id, onCommitOps ]);

    const handleAddRow = () => {
        const newId = `r-${uuidv4().slice(0, 6)}`;

        patchData({ rows: [ ...rows, newId ] });
    };

    const handleDeleteRow = (rowId: string) => {
        if (rows.length <= 1) return;
        patchData({ rows: rows.filter(r => r !== rowId) });
    };

    const handleMoveRow = (idx: number, dir: -1 | 1) => {
        const target = idx + dir;

        if (target < 0 || target >= rows.length) return;
        const next = [ ...rows ];

        [ next[idx], next[target] ] = [ next[target], next[idx] ];
        patchData({ rows: next });
    };

    const handleAddColumn = () => {
        const newCol: IColumnDef = {
            id: `c-${uuidv4().slice(0, 6)}`,
            title: `Column ${columns.length + 1}`,
            width: 150
        };

        patchData({ columns: [ ...columns, newCol ] });
    };

    const handleDeleteColumn = (colId: string) => {
        if (columns.length <= 1) return;
        patchData({ columns: columns.filter(c => c.id !== colId) });
    };

    const handleMoveColumn = (idx: number, dir: -1 | 1) => {
        const target = idx + dir;

        if (target < 0 || target >= columns.length) return;
        const next = [ ...columns ];

        [ next[idx], next[target] ] = [ next[target], next[idx] ];
        patchData({ columns: next });
    };

    const handleRenameColumn = (colId: string, title: string) => {
        patchData({
            columns: columns.map(c => (c.id === colId ? { ...c, title: title.trim() || c.title } : c))
        });
    };

    const handleResizeColumn = (colId: string, e: React.MouseEvent) => {
        if (!canEdit) return;
        e.stopPropagation();
        const col = columns.find(c => c.id === colId);

        if (!col) return;
        const startX = e.clientX;
        const startW = col.width;

        const onMove = (me: MouseEvent) => {
            const nextW = Math.max(80, Math.min(480, startW + (me.clientX - startX)));

            patchData({
                columns: columns.map(c => (c.id === colId ? { ...c, width: nextW } : c))
            });
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const handleFormatSelection = (fmt: 'bold' | 'italic' | 'left' | 'center' | 'right') => {
        if (!selectedRange || !canEdit) return;
        const rMin = Math.min(selectedRange.rStart, selectedRange.rEnd);
        const rMax = Math.max(selectedRange.rStart, selectedRange.rEnd);
        const cMin = Math.min(selectedRange.cStart, selectedRange.cEnd);
        const cMax = Math.max(selectedRange.cStart, selectedRange.cEnd);
        const ops: WhiteboardOperation[] = [];

        for (let r = rMin; r <= rMax; r++) {
            for (let c = cMin; c <= cMax; c++) {
                const key = `${rows[r]}:${columns[c].id}`;
                const cur = cells[key] || { value: '' };
                const hlc = nextHlc(actorId);
                const nextCell: ICellValue = { ...cur };

                if (fmt === 'bold') nextCell.bold = !cur.bold;
                else if (fmt === 'italic') nextCell.italic = !cur.italic;
                else nextCell.align = fmt;

                ops.push({
                    opId: uuidv4(),
                    type: 'patch_nested',
                    objectId: object.id,
                    nestedMapField: 'cells',
                    nestedKey: key,
                    nestedValue: nextCell,
                    hlc
                });
            }
        }
        if (ops.length) onCommitOps(ops);
    };

    const handleCopy = () => {
        if (!selectedRange) return;
        const rMin = Math.min(selectedRange.rStart, selectedRange.rEnd);
        const rMax = Math.max(selectedRange.rStart, selectedRange.rEnd);
        const cMin = Math.min(selectedRange.cStart, selectedRange.cEnd);
        const cMax = Math.max(selectedRange.cStart, selectedRange.cEnd);
        const lines: string[] = [];

        for (let r = rMin; r <= rMax; r++) {
            const colsOut: string[] = [];

            for (let c = cMin; c <= cMax; c++) {
                const key = `${rows[r]}:${columns[c].id}`;

                colsOut.push(cells[key]?.value || '');
            }
            lines.push(colsOut.join('\t'));
        }
        navigator.clipboard?.writeText(lines.join('\n')).catch(() => undefined);
    };

    const handlePaste = async () => {
        if (!selectedRange || !canEdit) return;
        try {
            const text = await navigator.clipboard.readText();
            const rMin = Math.min(selectedRange.rStart, selectedRange.rEnd);
            const cMin = Math.min(selectedRange.cStart, selectedRange.cEnd);
            const pastedRows = text.split(/\r?\n/).filter(Boolean);
            const ops: WhiteboardOperation[] = [];

            pastedRows.forEach((line, rOff) => {
                const rowId = rows[rMin + rOff];

                if (!rowId) return;
                line.split('\t').forEach((val, cOff) => {
                    const col = columns[cMin + cOff];

                    if (!col) return;
                    const key = `${rowId}:${col.id}`;
                    const hlc = nextHlc(actorId);

                    ops.push({
                        opId: uuidv4(),
                        type: 'patch_nested',
                        objectId: object.id,
                        nestedMapField: 'cells',
                        nestedKey: key,
                        nestedValue: { ...(cells[key] || {}), value: val },
                        hlc
                    });
                });
            });
            if (ops.length) onCommitOps(ops);
        } catch {
            // Clipboard permission denied
        }
    };

    const tableBodyHeight = Math.max(110, object.height - 86);
    const totalColsWidth = columns.reduce((s, c) => s + c.width, 64);

    return (
        <div
            className = 'wb-widget wb-table-widget'
            onPointerDown = { e => e.stopPropagation() }>
            <div className = 'wb-widget-header'>
                <span className = 'wb-widget-title'>{object.text || 'Data Table'}</span>
                <div className = 'wb-widget-actions'>
                    {canEdit && (
                        <>
                            <button
                                onClick = { () => handleFormatSelection('bold') }
                                title = 'Bold'
                                type = 'button'>B</button>
                            <button
                                onClick = { () => handleFormatSelection('italic') }
                                title = 'Italic'
                                type = 'button'><em>I</em></button>
                            <button
                                onClick = { handleCopy }
                                title = 'Copy selected cells'
                                type = 'button'>Copy</button>
                            <button
                                onClick = { handlePaste }
                                title = 'Paste'
                                type = 'button'>Paste</button>
                            <button
                                onClick = { handleAddRow }
                                type = 'button'>+ Row</button>
                            <button
                                onClick = { handleAddColumn }
                                type = 'button'>+ Col</button>
                        </>
                    )}
                </div>
            </div>

            <div
                className = 'wb-table-scroll'
                style = {{ width: '100%', overflowX: 'auto' }}>
                <div style = {{ minWidth: Math.max(totalColsWidth, object.width - 4) }}>
                    <div className = 'wb-table-thead'>
                        <div className = 'wb-table-row-idx'>#</div>
                        {columns.map((col, cIdx) => (
                            <div
                                className = 'wb-table-th'
                                key = { col.id }
                                style = {{ width: col.width }}>
                                {editingColId === col.id && canEdit ? (
                                    <input
                                        autoFocus = { true }
                                        className = 'wb-table-col-input'
                                        defaultValue = { col.title }
                                        onBlur = { e => {
                                            handleRenameColumn(col.id, e.target.value);
                                            setEditingColId(null);
                                        } }
                                        onKeyDown = { e => {
                                            if (e.key === 'Enter') {
                                                handleRenameColumn(col.id, (e.target as HTMLInputElement).value);
                                                setEditingColId(null);
                                            }
                                        } } />
                                ) : (
                                    <span
                                        className = 'wb-table-col-title'
                                        onDoubleClick = { () => canEdit && setEditingColId(col.id) }>
                                        {col.title}
                                    </span>
                                )}
                                {canEdit && (
                                    <span className = 'wb-table-col-tools'>
                                        <button
                                            onClick = { () => handleMoveColumn(cIdx, -1) }
                                            title = 'Move left'
                                            type = 'button'>‹</button>
                                        <button
                                            onClick = { () => handleMoveColumn(cIdx, 1) }
                                            title = 'Move right'
                                            type = 'button'>›</button>
                                        {columns.length > 1 && (
                                            <button
                                                onClick = { () => handleDeleteColumn(col.id) }
                                                title = 'Delete column'
                                                type = 'button'>×</button>
                                        )}
                                    </span>
                                )}
                                <div
                                    className = 'wb-table-col-resizer'
                                    onMouseDown = { e => handleResizeColumn(col.id, e) } />
                            </div>
                        ))}
                    </div>

                    <List
                        height = { tableBodyHeight }
                        itemCount = { rows.length }
                        itemSize = { 34 }
                        width = { Math.max(totalColsWidth, object.width - 4) }>
                        {({ index, style }) => {
                            const rowId = rows[index];

                            return (
                                <div
                                    className = 'wb-table-tr'
                                    key = { rowId }
                                    style = { style }>
                                    <div className = 'wb-table-row-idx'>
                                        <span>{index + 1}</span>
                                        {canEdit && (
                                            <span className = 'wb-table-row-actions'>
                                                <button
                                                    onClick = { () => handleMoveRow(index, -1) }
                                                    title = 'Move up'
                                                    type = 'button'>↑</button>
                                                <button
                                                    onClick = { () => handleMoveRow(index, 1) }
                                                    title = 'Move down'
                                                    type = 'button'>↓</button>
                                                {rows.length > 1 && (
                                                    <button
                                                        onClick = { () => handleDeleteRow(rowId) }
                                                        title = 'Delete row'
                                                        type = 'button'>×</button>
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    {columns.map((col, cIdx) => {
                                        const key = `${rowId}:${col.id}`;
                                        const cell = cells[key] || { value: '' };
                                        const selected = isCellSelected(index, cIdx);
                                        const isEditing = editingCell === key;

                                        return (
                                            <div
                                                className = { `wb-table-td ${selected ? 'selected' : ''}` }
                                                key = { key }
                                                onClick = { e => {
                                                    if (e.shiftKey && selectedRange) {
                                                        setSelectedRange({ ...selectedRange, rEnd: index, cEnd: cIdx });
                                                    } else {
                                                        setSelectedRange({ rStart: index, cStart: cIdx, rEnd: index, cEnd: cIdx });
                                                    }
                                                } }
                                                onDoubleClick = { () => canEdit && setEditingCell(key) }
                                                style = {{
                                                    width: col.width,
                                                    fontWeight: cell.bold ? 700 : 400,
                                                    fontStyle: cell.italic ? 'italic' : 'normal',
                                                    textAlign: cell.align || 'left'
                                                }}>
                                                {isEditing ? (
                                                    <input
                                                        autoFocus = { true }
                                                        className = 'wb-table-cell-input'
                                                        defaultValue = { cell.value }
                                                        onBlur = { e => {
                                                            updateCell(key, { value: e.target.value });
                                                            setEditingCell(null);
                                                        } }
                                                        onKeyDown = { e => {
                                                            if (e.key === 'Enter') {
                                                                updateCell(key, { value: (e.target as HTMLInputElement).value });
                                                                setEditingCell(null);
                                                            } else if (e.key === 'Escape') {
                                                                setEditingCell(null);
                                                            }
                                                        } } />
                                                ) : (
                                                    <span className = 'wb-table-cell-text'>{cell.value}</span>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        }}
                    </List>
                </div>
            </div>
        </div>
    );
};
