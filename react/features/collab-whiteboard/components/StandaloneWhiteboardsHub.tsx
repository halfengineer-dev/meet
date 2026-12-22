/* eslint-disable react/jsx-no-bind */
import React, { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { getAccessToken } from '../../auth/functions';
import { whiteboardApiClient } from '../api';
import { WHITEBOARD_TEMPLATES, buildTemplateDocument } from '../templates';
import { WhiteboardMetadata } from '../types';

interface IStandaloneWhiteboardsHubProps {
    onOpenBoard: (boardId: string) => void;
}

export const StandaloneWhiteboardsHub: React.FC<IStandaloneWhiteboardsHubProps> = ({
    onOpenBoard
}) => {
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));
    const authUser = useSelector((state: IReduxState) => (state as any)['features/auth']?.user);

    const [ boards, setBoards ] = useState<WhiteboardMetadata[]>([]);
    const [ loading, setLoading ] = useState(true);
    const [ search, setSearch ] = useState('');
    const [ showTemplates, setShowTemplates ] = useState(false);
    const [ renamingId, setRenamingId ] = useState<string | null>(null);
    const [ renameValue, setRenameValue ] = useState('');
    const [ error, setError ] = useState<string | null>(null);

    const loadBoards = useCallback(async () => {
        if (!accessToken) return;
        setLoading(true);
        try {
            const res = await whiteboardApiClient.listBoards(accessToken, { search });

            setBoards(res.whiteboards || []);
            setError(null);
        } catch (err: any) {
            setError(err?.message || 'Failed to load whiteboards');
        } finally {
            setLoading(false);
        }
    }, [ accessToken, search ]);

    useEffect(() => {
        loadBoards();
    }, [ loadBoards ]);

    const handleCreateBoard = async (templateId?: string, title?: string) => {
        if (!accessToken) return;
        try {
            const initialDocument = templateId
                ? buildTemplateDocument(templateId, authUser?.id || 'local')
                : undefined;
            const res = await whiteboardApiClient.createBoard(accessToken, {
                title: title || (templateId ? `${WHITEBOARD_TEMPLATES.find(t => t.id === templateId)?.name || 'Whiteboard'} — Faceonn` : 'Untitled Whiteboard — Faceonn'),
                templateId: templateId || null,
                initialDocument
            });

            onOpenBoard(res.whiteboard.id);
        } catch (err: any) {
            setError(err?.message || 'Failed to create whiteboard');
        }
    };

    const handleDuplicate = async (boardId: string) => {
        if (!accessToken) return;
        await whiteboardApiClient.duplicateBoard(accessToken, boardId);
        loadBoards();
    };

    const handleDelete = async (boardId: string) => {
        if (!accessToken) return;
        await whiteboardApiClient.deleteBoard(accessToken, boardId);
        loadBoards();
    };

    const handleRename = async (boardId: string) => {
        if (!accessToken || !renameValue.trim()) {
            setRenamingId(null);

            return;
        }
        await whiteboardApiClient.updateBoard(accessToken, boardId, { title: renameValue.trim() });
        setRenamingId(null);
        loadBoards();
    };

    return (
        <div className = 'wb-hub-container'>
            <div className = 'wb-hub-header'>
                <div>
                    <h2>Whiteboards</h2>
                    <p>Create, organize, and collaborate on visual workspaces — inside or outside meetings.</p>
                </div>
                <div className = 'wb-hub-actions'>
                    <input
                        className = 'wb-hub-search'
                        onChange = { e => setSearch(e.target.value) }
                        placeholder = 'Search whiteboards...'
                        type = 'search'
                        value = { search } />
                    <button
                        className = 'wb-btn-secondary'
                        onClick = { () => setShowTemplates(!showTemplates) }
                        type = 'button'>
                        {showTemplates ? 'Hide Templates' : 'From Template'}
                    </button>
                    <button
                        className = 'wb-btn-primary'
                        onClick = { () => handleCreateBoard() }
                        type = 'button'>
                        + New Whiteboard
                    </button>
                </div>
            </div>

            {error && <div className = 'wb-modal-error'>{error}</div>}

            {showTemplates && (
                <div className = 'wb-hub-templates-strip'>
                    {WHITEBOARD_TEMPLATES.map(tpl => (
                        <button
                            className = 'wb-hub-tpl-card'
                            key = { tpl.id }
                            onClick = { () => handleCreateBoard(tpl.id) }
                            type = 'button'>
                            <strong>{tpl.name}</strong>
                            <span>{tpl.description}</span>
                        </button>
                    ))}
                </div>
            )}

            {loading ? (
                <div className = 'wb-hub-loading'>Loading recent whiteboards...</div>
            ) : boards.length === 0 ? (
                <div className = 'wb-hub-empty'>
                    <h3>No whiteboards yet</h3>
                    <p>Start a blank board or choose a template for brainstorming, flowcharts, mind maps, or sprint planning.</p>
                    <button
                        className = 'wb-btn-primary'
                        onClick = { () => handleCreateBoard() }
                        type = 'button'>
                        Create First Whiteboard
                    </button>
                </div>
            ) : (
                <div className = 'wb-hub-grid'>
                    {boards.map(b => (
                        <div
                            className = 'wb-hub-card'
                            key = { b.id }>
                            <div
                                className = 'wb-hub-card-preview'
                                onClick = { () => onOpenBoard(b.id) }>
                                <span className = 'wb-hub-card-count'>{b.objectCount} objects</span>
                                <span className = 'wb-hub-card-role'>{b.role || 'owner'}</span>
                            </div>
                            <div className = 'wb-hub-card-body'>
                                {renamingId === b.id ? (
                                    <input
                                        autoFocus = { true }
                                        className = 'wb-hub-rename-input'
                                        onBlur = { () => handleRename(b.id) }
                                        onChange = { e => setRenameValue(e.target.value) }
                                        onKeyDown = { e => {
                                            if (e.key === 'Enter') handleRename(b.id);
                                            if (e.key === 'Escape') setRenamingId(null);
                                        } }
                                        value = { renameValue } />
                                ) : (
                                    <h4 onClick = { () => onOpenBoard(b.id) }>{b.title}</h4>
                                )}
                                <p>Updated {new Date(b.updatedAt).toLocaleDateString()} • {b.accessMode}</p>
                            </div>
                            <div className = 'wb-hub-card-footer'>
                                <button
                                    onClick = { () => onOpenBoard(b.id) }
                                    type = 'button'>Open</button>
                                <button
                                    onClick = { () => {
                                        setRenamingId(b.id);
                                        setRenameValue(b.title);
                                    } }
                                    type = 'button'>Rename</button>
                                <button
                                    onClick = { () => handleDuplicate(b.id) }
                                    type = 'button'>Duplicate</button>
                                {b.role === 'owner' && (
                                    <button
                                        className = 'danger'
                                        onClick = { () => handleDelete(b.id) }
                                        type = 'button'>Delete</button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
