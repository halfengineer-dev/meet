/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import React, { useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';

import { KANBAN_DEFAULT_COLUMNS } from '../../constants';
import { nextHlc } from '../../crdt';
import { WhiteboardObject, WhiteboardOperation } from '../../types';

interface IKanbanColumn {
    color: string;
    id: string;
    order: number;
    title: string;
}

interface IKanbanCard {
    assignee?: string;
    columnId: string;
    description?: string;
    dueDate?: string;
    id: string;
    labels?: string[];
    order: number;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    title: string;
}

interface IKanbanWidgetProps {
    actorId: string;
    canEdit: boolean;
    object: WhiteboardObject;
    onCommitOps: (ops: WhiteboardOperation[]) => void;
}

const PRIORITY_BADGE: Record<string, { bg: string; fg: string; label: string; }> = {
    low: { bg: '#f1f5f9', fg: '#475569', label: 'Low' },
    medium: { bg: '#dbeafe', fg: '#1d4ed8', label: 'Medium' },
    high: { bg: '#fef3c7', fg: '#b45309', label: 'High' },
    urgent: { bg: '#fee2e2', fg: '#b91c1c', label: 'Urgent' }
};

export const KanbanWidget: React.FC<IKanbanWidgetProps> = ({
    actorId,
    canEdit,
    object,
    onCommitOps
}) => {
    const columnsMap: Record<string, IKanbanColumn> = useMemo(() => {
        if (object.data?.columns && Object.keys(object.data.columns).length > 0) {
            return object.data.columns;
        }
        const defaults: Record<string, IKanbanColumn> = {};

        KANBAN_DEFAULT_COLUMNS.forEach((c, idx) => {
            defaults[c.id] = { ...c, order: idx };
        });

        return defaults;
    }, [ object.data?.columns ]);

    const cardsMap: Record<string, IKanbanCard> = useMemo(
        () => object.data?.cards || {},
        [ object.data?.cards ]
    );

    const sortedColumns = useMemo(
        () => Object.values(columnsMap).sort((a, b) => a.order - b.order),
        [ columnsMap ]
    );

    const [ draggingCardId, setDraggingCardId ] = useState<string | null>(null);
    const [ editingCardId, setEditingCardId ] = useState<string | null>(null);
    const [ editingColId, setEditingColId ] = useState<string | null>(null);

    const commitNested = (mapField: 'columns' | 'cards', key: string, val: any) => {
        if (!canEdit) return;
        const hlc = nextHlc(actorId);

        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_nested',
            objectId: object.id,
            nestedMapField: mapField,
            nestedKey: key,
            nestedValue: val,
            hlc
        } ]);
    };

    const handleAddColumn = () => {
        const colId = `col-${uuidv4().slice(0, 6)}`;

        commitNested('columns', colId, {
            id: colId,
            title: 'New Column',
            color: '#6366f1',
            order: sortedColumns.length
        });
    };

    const handleAddCard = (columnId: string) => {
        const cardId = `card-${uuidv4().slice(0, 6)}`;
        const countInCol = Object.values(cardsMap).filter(c => c.columnId === columnId).length;

        commitNested('cards', cardId, {
            id: cardId,
            columnId,
            title: 'New Task',
            description: '',
            priority: 'medium',
            assignee: '',
            dueDate: '',
            labels: [],
            order: countInCol
        });
        setEditingCardId(cardId);
    };

    const handleDropOnColumn = (targetColumnId: string) => {
        if (!draggingCardId || !canEdit) return;
        const card = cardsMap[draggingCardId];

        if (!card) return;
        const countInCol = Object.values(cardsMap).filter(c => c.columnId === targetColumnId).length;

        commitNested('cards', card.id, {
            ...card,
            columnId: targetColumnId,
            order: countInCol
        });
        setDraggingCardId(null);
    };

    const handleReorderCard = (card: IKanbanCard, dir: -1 | 1) => {
        const colCards = Object.values(cardsMap)
            .filter(c => c.columnId === card.columnId)
            .sort((a, b) => a.order - b.order);
        const idx = colCards.findIndex(c => c.id === card.id);
        const targetIdx = idx + dir;

        if (targetIdx < 0 || targetIdx >= colCards.length) return;
        const other = colCards[targetIdx];
        const hlc1 = nextHlc(actorId);
        const hlc2 = nextHlc(actorId);

        onCommitOps([
            {
                opId: uuidv4(),
                type: 'patch_nested',
                objectId: object.id,
                nestedMapField: 'cards',
                nestedKey: card.id,
                nestedValue: { ...card, order: targetIdx },
                hlc: hlc1
            },
            {
                opId: uuidv4(),
                type: 'patch_nested',
                objectId: object.id,
                nestedMapField: 'cards',
                nestedKey: other.id,
                nestedValue: { ...other, order: idx },
                hlc: hlc2
            }
        ]);
    };

    const editingCard = editingCardId ? cardsMap[editingCardId] : null;

    return (
        <div
            className = 'wb-widget wb-kanban-widget'
            onPointerDown = { e => e.stopPropagation() }>
            <div className = 'wb-widget-header'>
                <span className = 'wb-widget-title'>{object.text || 'Kanban Board'}</span>
                {canEdit && (
                    <div className = 'wb-widget-actions'>
                        <button
                            onClick = { handleAddColumn }
                            type = 'button'>+ Column</button>
                    </div>
                )}
            </div>

            <div className = 'wb-kanban-columns'>
                {sortedColumns.map(col => {
                    const colCards = Object.values(cardsMap)
                        .filter(c => c.columnId === col.id)
                        .sort((a, b) => a.order - b.order);

                    return (
                        <div
                            className = 'wb-kanban-col'
                            key = { col.id }
                            onDragOver = { e => e.preventDefault() }
                            onDrop = { () => handleDropOnColumn(col.id) }>
                            <div className = 'wb-kanban-col-head'>
                                <span
                                    className = 'wb-kanban-dot'
                                    style = {{ backgroundColor: col.color }} />
                                {editingColId === col.id && canEdit ? (
                                    <input
                                        autoFocus = { true }
                                        className = 'wb-kanban-col-input'
                                        defaultValue = { col.title }
                                        onBlur = { e => {
                                            commitNested('columns', col.id, { ...col, title: e.target.value.trim() || col.title });
                                            setEditingColId(null);
                                        } }
                                        onKeyDown = { e => {
                                            if (e.key === 'Enter') {
                                                commitNested('columns', col.id, {
                                                    ...col,
                                                    title: (e.target as HTMLInputElement).value.trim() || col.title
                                                });
                                                setEditingColId(null);
                                            }
                                        } } />
                                ) : (
                                    <span
                                        className = 'wb-kanban-col-title'
                                        onDoubleClick = { () => canEdit && setEditingColId(col.id) }>
                                        {col.title}
                                    </span>
                                )}
                                <span className = 'wb-kanban-count'>{colCards.length}</span>
                                {canEdit && sortedColumns.length > 1 && (
                                    <button
                                        className = 'wb-kanban-del-col'
                                        onClick = { () => commitNested('columns', col.id, null) }
                                        title = 'Delete column'
                                        type = 'button'>×</button>
                                )}
                            </div>

                            <div className = 'wb-kanban-card-list'>
                                {colCards.map(card => {
                                    const badge = PRIORITY_BADGE[card.priority] || PRIORITY_BADGE.medium;

                                    return (
                                        <div
                                            className = 'wb-kanban-card'
                                            draggable = { canEdit }
                                            key = { card.id }
                                            onDoubleClick = { () => canEdit && setEditingCardId(card.id) }
                                            onDragStart = { () => setDraggingCardId(card.id) }>
                                            <div className = 'wb-kanban-card-top'>
                                                <span
                                                    className = 'wb-kanban-badge'
                                                    style = {{ backgroundColor: badge.bg, color: badge.fg }}>
                                                    {badge.label}
                                                </span>
                                                {canEdit && (
                                                    <span className = 'wb-kanban-card-ops'>
                                                        <button
                                                            onClick = { () => handleReorderCard(card, -1) }
                                                            title = 'Move up'
                                                            type = 'button'>↑</button>
                                                        <button
                                                            onClick = { () => handleReorderCard(card, 1) }
                                                            title = 'Move down'
                                                            type = 'button'>↓</button>
                                                        <button
                                                            onClick = { () => setEditingCardId(card.id) }
                                                            title = 'Edit card'
                                                            type = 'button'>✎</button>
                                                        <button
                                                            onClick = { () => commitNested('cards', card.id, null) }
                                                            title = 'Delete card'
                                                            type = 'button'>×</button>
                                                    </span>
                                                )}
                                            </div>
                                            <div className = 'wb-kanban-card-title'>{card.title}</div>
                                            {card.description && (
                                                <div className = 'wb-kanban-card-desc'>{card.description}</div>
                                            )}
                                            {(card.labels && card.labels.length > 0) && (
                                                <div className = 'wb-kanban-labels'>
                                                    {card.labels.map((lbl, i) => (
                                                        <span
                                                            className = 'wb-kanban-label'
                                                            key = { i }>{lbl}</span>
                                                    ))}
                                                </div>
                                            )}
                                            {(card.assignee || card.dueDate) && (
                                                <div className = 'wb-kanban-card-meta'>
                                                    {card.assignee && <span>@{card.assignee}</span>}
                                                    {card.dueDate && <span>{card.dueDate}</span>}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {canEdit && (
                                <button
                                    className = 'wb-kanban-add-card'
                                    onClick = { () => handleAddCard(col.id) }
                                    type = 'button'>
                                    + Add card
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            {editingCard && canEdit && (
                <div className = 'wb-kanban-editor-modal'>
                    <div className = 'wb-kanban-editor-head'>
                        <strong>Edit Card</strong>
                        <button
                            onClick = { () => setEditingCardId(null) }
                            type = 'button'>Done</button>
                    </div>
                    <label>
                        Title
                        <input
                            onChange = { e => commitNested('cards', editingCard.id, { ...editingCard, title: e.target.value }) }
                            value = { editingCard.title } />
                    </label>
                    <label>
                        Description
                        <textarea
                            onChange = { e => commitNested('cards', editingCard.id, { ...editingCard, description: e.target.value }) }
                            rows = { 2 }
                            value = { editingCard.description || '' } />
                    </label>
                    <div className = 'wb-kanban-editor-row'>
                        <label>
                            Priority
                            <select
                                onChange = { e => commitNested('cards', editingCard.id, { ...editingCard, priority: e.target.value }) }
                                value = { editingCard.priority }>
                                <option value = 'low'>Low</option>
                                <option value = 'medium'>Medium</option>
                                <option value = 'high'>High</option>
                                <option value = 'urgent'>Urgent</option>
                            </select>
                        </label>
                        <label>
                            Assignee
                            <input
                                onChange = { e => commitNested('cards', editingCard.id, { ...editingCard, assignee: e.target.value }) }
                                placeholder = 'Name'
                                value = { editingCard.assignee || '' } />
                        </label>
                        <label>
                            Due Date
                            <input
                                onChange = { e => commitNested('cards', editingCard.id, { ...editingCard, dueDate: e.target.value }) }
                                type = 'date'
                                value = { editingCard.dueDate || '' } />
                        </label>
                    </div>
                    <label>
                        Labels (comma separated)
                        <input
                            onChange = { e => commitNested('cards', editingCard.id, {
                                ...editingCard,
                                labels: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                            }) }
                            value = { (editingCard.labels || []).join(', ') } />
                    </label>
                </div>
            )}
        </div>
    );
};
