/* eslint-disable react/jsx-no-bind, react-native/no-inline-styles */
import React, { useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';

import { nextHlc } from '../../crdt';
import { WhiteboardObject, WhiteboardOperation } from '../../types';

interface ITimelineTask {
    color: string;
    dependsOn?: string[];
    durationDays: number;
    id: string;
    owner?: string;
    startDay: number;
    status: 'planned' | 'in_progress' | 'review' | 'done' | 'blocked';
    title: string;
}

interface ITimelineWidgetProps {
    actorId: string;
    canEdit: boolean;
    object: WhiteboardObject;
    onCommitOps: (ops: WhiteboardOperation[]) => void;
}

const STATUS_COLORS: Record<string, string> = {
    planned: '#64748b',
    in_progress: '#2563eb',
    review: '#7c3aed',
    done: '#059669',
    blocked: '#dc2626'
};

export const TimelineWidget: React.FC<ITimelineWidgetProps> = ({
    actorId,
    canEdit,
    object,
    onCommitOps
}) => {
    const zoomDays = Number(object.data?.zoomDays || 30);
    const tasksMap: Record<string, ITimelineTask> = useMemo(
        () => object.data?.tasks || {},
        [ object.data?.tasks ]
    );
    const tasks = useMemo(
        () => Object.values(tasksMap).sort((a, b) => a.startDay - b.startDay),
        [ tasksMap ]
    );

    const [ editingTaskId, setEditingTaskId ] = useState<string | null>(null);

    const pxPerDay = Math.max(14, (object.width - 260) / Math.max(10, zoomDays));

    const commitTask = (taskId: string, val: ITimelineTask | null) => {
        if (!canEdit) return;
        const hlc = nextHlc(actorId);

        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_nested',
            objectId: object.id,
            nestedMapField: 'tasks',
            nestedKey: taskId,
            nestedValue: val,
            hlc
        } ]);
    };

    const handleZoomChange = (nextZoomDays: number) => {
        if (!canEdit) return;
        const hlc = nextHlc(actorId);

        onCommitOps([ {
            opId: uuidv4(),
            type: 'patch_object',
            objectId: object.id,
            fields: {
                data: { ...(object.data || {}), zoomDays: Math.max(14, Math.min(90, nextZoomDays)) }
            },
            hlc
        } ]);
    };

    const handleAddTask = () => {
        const id = `t-${uuidv4().slice(0, 6)}`;

        commitTask(id, {
            id,
            title: 'New Milestone',
            startDay: 2,
            durationDays: 6,
            owner: 'Owner',
            status: 'planned',
            color: STATUS_COLORS.planned,
            dependsOn: []
        });
        setEditingTaskId(id);
    };

    const handleDragTask = (task: ITimelineTask, mode: 'move' | 'resize', e: React.MouseEvent) => {
        if (!canEdit) return;
        e.stopPropagation();
        const startX = e.clientX;
        const origStart = task.startDay;
        const origDur = task.durationDays;

        const onMove = (me: MouseEvent) => {
            const deltaDays = Math.round((me.clientX - startX) / pxPerDay);

            if (mode === 'move') {
                commitTask(task.id, { ...task, startDay: Math.max(0, origStart + deltaDays) });
            } else {
                commitTask(task.id, { ...task, durationDays: Math.max(1, origDur + deltaDays) });
            }
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const editingTask = editingTaskId ? tasksMap[editingTaskId] : null;
    const dayTicks = Array.from({ length: zoomDays }, (_, i) => i + 1);

    return (
        <div
            className = 'wb-widget wb-timeline-widget'
            onPointerDown = { e => e.stopPropagation() }>
            <div className = 'wb-widget-header'>
                <span className = 'wb-widget-title'>{object.text || 'Project Timeline'}</span>
                <div className = 'wb-widget-actions'>
                    {canEdit && (
                        <>
                            <button
                                onClick = { () => handleZoomChange(zoomDays - 7) }
                                title = 'Zoom in'
                                type = 'button'>Zoom +</button>
                            <button
                                onClick = { () => handleZoomChange(zoomDays + 7) }
                                title = 'Zoom out'
                                type = 'button'>Zoom -</button>
                            <button
                                onClick = { handleAddTask }
                                type = 'button'>+ Task</button>
                        </>
                    )}
                </div>
            </div>

            <div className = 'wb-timeline-body'>
                <div className = 'wb-timeline-header-row'>
                    <div className = 'wb-timeline-sidebar-col'>Task & Owner</div>
                    <div className = 'wb-timeline-days'>
                        {dayTicks.map(d => (
                            <div
                                className = 'wb-timeline-day'
                                key = { d }
                                style = {{ width: pxPerDay }}>
                                {d % 2 === 1 ? `D${d}` : ''}
                            </div>
                        ))}
                    </div>
                </div>

                <div className = 'wb-timeline-rows'>
                    <svg className = 'wb-timeline-deps-svg'>
                        {tasks.map((task, idx) =>
                            (task.dependsOn || []).map(depId => {
                                const depIdx = tasks.findIndex(t => t.id === depId);
                                const depTask = tasks[depIdx];

                                if (!depTask || depIdx === -1) return null;
                                const x1 = 230 + (depTask.startDay + depTask.durationDays) * pxPerDay;
                                const y1 = depIdx * 40 + 20;
                                const x2 = 230 + task.startDay * pxPerDay;
                                const y2 = idx * 40 + 20;

                                return (
                                    <path
                                        d = { `M ${x1} ${y1} C ${x1 + 18} ${y1}, ${x2 - 18} ${y2}, ${x2} ${y2}` }
                                        fill = 'none'
                                        key = { `${depId}->${task.id}` }
                                        stroke = '#94a3b8'
                                        strokeDasharray = '4 2'
                                        strokeWidth = '1.5' />
                                );
                            })
                        )}
                    </svg>

                    {tasks.map(task => {
                        const barColor = STATUS_COLORS[task.status] || task.color || '#2563eb';

                        return (
                            <div
                                className = 'wb-timeline-row'
                                key = { task.id }>
                                <div className = 'wb-timeline-sidebar-col'>
                                    <span
                                        className = 'wb-timeline-task-name'
                                        onDoubleClick = { () => canEdit && setEditingTaskId(task.id) }
                                        title = { task.title }>
                                        {task.title}
                                    </span>
                                    <span className = 'wb-timeline-task-owner'>{task.owner || ''}</span>
                                    {canEdit && (
                                        <button
                                            className = 'wb-timeline-del'
                                            onClick = { () => commitTask(task.id, null) }
                                            title = 'Delete task'
                                            type = 'button'>×</button>
                                    )}
                                </div>
                                <div className = 'wb-timeline-track'>
                                    <div
                                        className = 'wb-timeline-bar'
                                        onDoubleClick = { () => canEdit && setEditingTaskId(task.id) }
                                        onMouseDown = { e => handleDragTask(task, 'move', e) }
                                        style = {{
                                            left: task.startDay * pxPerDay,
                                            width: Math.max(pxPerDay, task.durationDays * pxPerDay),
                                            backgroundColor: barColor
                                        }}>
                                        <span className = 'wb-timeline-bar-label'>
                                            {task.title} ({task.durationDays}d)
                                        </span>
                                        {canEdit && (
                                            <div
                                                className = 'wb-timeline-bar-resize'
                                                onMouseDown = { e => handleDragTask(task, 'resize', e) } />
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {editingTask && canEdit && (
                <div className = 'wb-kanban-editor-modal'>
                    <div className = 'wb-kanban-editor-head'>
                        <strong>Edit Timeline Task</strong>
                        <button
                            onClick = { () => setEditingTaskId(null) }
                            type = 'button'>Done</button>
                    </div>
                    <label>
                        Title
                        <input
                            onChange = { e => commitTask(editingTask.id, { ...editingTask, title: e.target.value }) }
                            value = { editingTask.title } />
                    </label>
                    <div className = 'wb-kanban-editor-row'>
                        <label>
                            Owner
                            <input
                                onChange = { e => commitTask(editingTask.id, { ...editingTask, owner: e.target.value }) }
                                value = { editingTask.owner || '' } />
                        </label>
                        <label>
                            Status
                            <select
                                onChange = { e => commitTask(editingTask.id, {
                                    ...editingTask,
                                    status: e.target.value as ITimelineTask['status'],
                                    color: STATUS_COLORS[e.target.value] || editingTask.color
                                }) }
                                value = { editingTask.status }>
                                <option value = 'planned'>Planned</option>
                                <option value = 'in_progress'>In Progress</option>
                                <option value = 'review'>Review</option>
                                <option value = 'done'>Done</option>
                                <option value = 'blocked'>Blocked</option>
                            </select>
                        </label>
                    </div>
                    <div className = 'wb-kanban-editor-row'>
                        <label>
                            Start Day
                            <input
                                min = { 0 }
                                onChange = { e => commitTask(editingTask.id, { ...editingTask, startDay: Math.max(0, Number(e.target.value)) }) }
                                type = 'number'
                                value = { editingTask.startDay } />
                        </label>
                        <label>
                            Duration (days)
                            <input
                                min = { 1 }
                                onChange = { e => commitTask(editingTask.id, { ...editingTask, durationDays: Math.max(1, Number(e.target.value)) }) }
                                type = 'number'
                                value = { editingTask.durationDays } />
                        </label>
                        <label>
                            Depends On
                            <select
                                onChange = { e => {
                                    const val = e.target.value;

                                    commitTask(editingTask.id, {
                                        ...editingTask,
                                        dependsOn: val ? [ val ] : []
                                    });
                                } }
                                value = { editingTask.dependsOn?.[0] || '' }>
                                <option value = ''>None</option>
                                {tasks.filter(t => t.id !== editingTask.id).map(t => (
                                    <option
                                        key = { t.id }
                                        value = { t.id }>{t.title}</option>
                                ))}
                            </select>
                        </label>
                    </div>
                </div>
            )}
        </div>
    );
};
