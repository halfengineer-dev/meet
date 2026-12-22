/* eslint-disable react/jsx-no-bind */
import React, { useState } from 'react';

import { WHITEBOARD_TEMPLATES } from '../templates';
import { WhiteboardTool } from '../types';

interface IAddCreateMenuProps {
    onClose: () => void;
    onInsertTemplate: (templateId: string) => void;
    onOpenTemplateGallery: () => void;
    onSelectTool: (tool: WhiteboardTool) => void;
}

export const AddCreateMenu: React.FC<IAddCreateMenuProps> = ({
    onClose,
    onInsertTemplate,
    onOpenTemplateGallery,
    onSelectTool
}) => {
    const [ tab, setTab ] = useState<'tools' | 'templates'>('tools');

    const pick = (tool: WhiteboardTool) => {
        onSelectTool(tool);
        onClose();
    };

    return (
        <div
            className = 'wb-add-menu'
            onPointerDown = { e => e.stopPropagation() }>
            <div className = 'wb-add-menu-tabs'>
                <button
                    className = { tab === 'tools' ? 'active' : '' }
                    onClick = { () => setTab('tools') }
                    type = 'button'>
                    Tools & Objects
                </button>
                <button
                    className = { tab === 'templates' ? 'active' : '' }
                    onClick = { () => setTab('templates') }
                    type = 'button'>
                    Templates
                </button>
            </div>

            {tab === 'tools' ? (
                <div className = 'wb-add-menu-grid'>
                    <div className = 'wb-add-section'>
                        <h4>Drawing</h4>
                        <button
                            onClick = { () => pick('pen') }
                            type = 'button'>Freehand Pen</button>
                        <button
                            onClick = { () => pick('highlighter') }
                            type = 'button'>Highlighter</button>
                        <button
                            onClick = { () => pick('eraser') }
                            type = 'button'>Eraser</button>
                        <button
                            onClick = { () => pick('rect') }
                            type = 'button'>Shapes</button>
                        <button
                            onClick = { () => pick('connector') }
                            type = 'button'>Connectors</button>
                    </div>
                    <div className = 'wb-add-section'>
                        <h4>Collaboration</h4>
                        <button
                            onClick = { () => pick('sticky') }
                            type = 'button'>Sticky Notes</button>
                        <button
                            onClick = { () => pick('text') }
                            type = 'button'>Text</button>
                        <button
                            onClick = { () => pick('comment') }
                            type = 'button'>Comments</button>
                    </div>
                    <div className = 'wb-add-section'>
                        <h4>Diagrams</h4>
                        <button
                            onClick = { () => {
                                onInsertTemplate('flowchart');
                                onClose();
                            } }
                            type = 'button'>Flowchart</button>
                        <button
                            onClick = { () => pick('mindmap_node') }
                            type = 'button'>Mind Map</button>
                        <button
                            onClick = { () => {
                                onInsertTemplate('architecture');
                                onClose();
                            } }
                            type = 'button'>Architecture Diagram</button>
                        <button
                            onClick = { () => pick('diagram_node') }
                            type = 'button'>Process Diagram Node</button>
                    </div>
                    <div className = 'wb-add-section'>
                        <h4>Productivity</h4>
                        <button
                            onClick = { () => pick('table') }
                            type = 'button'>Data Table</button>
                        <button
                            onClick = { () => pick('kanban') }
                            type = 'button'>Kanban Board</button>
                        <button
                            onClick = { () => pick('timeline') }
                            type = 'button'>Timeline</button>
                    </div>
                </div>
            ) : (
                <div className = 'wb-add-templates-list'>
                    {WHITEBOARD_TEMPLATES.slice(0, 8).map(tpl => (
                        <button
                            className = 'wb-add-tpl-item'
                            key = { tpl.id }
                            onClick = { () => {
                                onInsertTemplate(tpl.id);
                                onClose();
                            } }
                            type = 'button'>
                            <strong>{tpl.name}</strong>
                            <span>{tpl.description}</span>
                        </button>
                    ))}
                    <button
                        className = 'wb-add-browse-all'
                        onClick = { () => {
                            onClose();
                            onOpenTemplateGallery();
                        } }
                        type = 'button'>
                        Open Full Template Gallery →
                    </button>
                </div>
            )}
        </div>
    );
};
