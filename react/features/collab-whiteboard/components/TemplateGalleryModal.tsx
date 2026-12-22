/* eslint-disable react/jsx-no-bind */
import React, { useState } from 'react';

import { WHITEBOARD_TEMPLATES } from '../templates';

interface ITemplateGalleryModalProps {
    onClose: () => void;
    onSelectTemplate: (templateId: string) => void;
}

export const TemplateGalleryModal: React.FC<ITemplateGalleryModalProps> = ({
    onClose,
    onSelectTemplate
}) => {
    const [ category, setCategory ] = useState<string>('all');

    const filtered = category === 'all'
        ? WHITEBOARD_TEMPLATES
        : WHITEBOARD_TEMPLATES.filter(t => t.category === category);

    return (
        <div
            className = 'wb-modal-backdrop'
            onClick = { onClose }>
            <div
                className = 'wb-modal wb-template-modal'
                onClick = { e => e.stopPropagation() }>
                <div className = 'wb-modal-header'>
                    <div>
                        <h3>Faceonn Whiteboard Templates</h3>
                        <p>Insert fully editable collaborative frameworks directly onto your canvas.</p>
                    </div>
                    <button
                        className = 'wb-modal-close'
                        onClick = { onClose }
                        type = 'button'>×</button>
                </div>

                <div className = 'wb-template-filters'>
                    {[ 'all', 'collaboration', 'diagrams', 'planning', 'strategy' ].map(cat => (
                        <button
                            className = { category === cat ? 'active' : '' }
                            key = { cat }
                            onClick = { () => setCategory(cat) }
                            type = 'button'>
                            {cat.charAt(0).toUpperCase() + cat.slice(1)}
                        </button>
                    ))}
                </div>

                <div className = 'wb-template-grid'>
                    {filtered.map(tpl => (
                        <button
                            className = 'wb-template-card'
                            key = { tpl.id }
                            onClick = { () => {
                                onSelectTemplate(tpl.id);
                                onClose();
                            } }
                            type = 'button'>
                            <span className = 'wb-template-cat'>{tpl.category}</span>
                            <strong>{tpl.name}</strong>
                            <p>{tpl.description}</p>
                            <span className = 'wb-template-cta'>Use Template →</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
