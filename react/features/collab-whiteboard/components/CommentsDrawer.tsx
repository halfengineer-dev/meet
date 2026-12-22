/* eslint-disable react/jsx-no-bind */
import React, { useMemo, useState } from 'react';

import { REACTION_EMOJIS } from '../constants';
import { WhiteboardComment, WhiteboardRole } from '../types';

interface ICommentsDrawerProps {
    actorId: string;
    comments: WhiteboardComment[];
    focusedObjectId: string | null;
    onAddComment: (payload: { body: string; objectId?: string | null; parentId?: string | null; x?: number; y?: number; }) => Promise<any>;
    onClose: () => void;
    onDeleteComment: (commentId: string) => Promise<void>;
    onReact: (commentId: string, emoji: string) => Promise<void>;
    onResolve: (commentId: string, resolved: boolean) => Promise<void>;
    pendingCoords: { x: number; y: number; } | null;
    role: WhiteboardRole;
}

export const CommentsDrawer: React.FC<ICommentsDrawerProps> = ({
    actorId,
    comments,
    focusedObjectId,
    onAddComment,
    onClose,
    onDeleteComment,
    onReact,
    onResolve,
    pendingCoords,
    role
}) => {
    const [ filter, setFilter ] = useState<'open' | 'resolved'>('open');
    const [ body, setBody ] = useState('');
    const [ replyToId, setReplyToId ] = useState<string | null>(null);
    const [ replyText, setReplyText ] = useState('');

    const canComment = role === 'owner' || role === 'editor' || role === 'commenter';

    const rootComments = useMemo(() => {
        return comments
            .filter(c => !c.parentId)
            .filter(c => (filter === 'open' ? !c.resolved : c.resolved))
            .filter(c => (!focusedObjectId ? true : c.objectId === focusedObjectId));
    }, [ comments, filter, focusedObjectId ]);

    const repliesByParent = useMemo(() => {
        const map: Record<string, WhiteboardComment[]> = {};

        for (const c of comments) {
            if (c.parentId) {
                map[c.parentId] = map[c.parentId] || [];
                map[c.parentId].push(c);
            }
        }

        return map;
    }, [ comments ]);

    const handleSubmitNew = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!body.trim() || !canComment) return;
        await onAddComment({
            body: body.trim(),
            objectId: focusedObjectId || null,
            x: pendingCoords?.x || 200,
            y: pendingCoords?.y || 200
        });
        setBody('');
    };

    const handleSubmitReply = async (parentId: string) => {
        if (!replyText.trim() || !canComment) return;
        await onAddComment({
            body: replyText.trim(),
            parentId
        });
        setReplyText('');
        setReplyToId(null);
    };

    return (
        <aside
            className = 'wb-comments-drawer'
            onPointerDown = { e => e.stopPropagation() }>
            <div className = 'wb-comments-header'>
                <div>
                    <h4>Comments</h4>
                    {focusedObjectId && <span className = 'wb-comments-scope'>Filtered to selected object</span>}
                </div>
                <button
                    onClick = { onClose }
                    type = 'button'>×</button>
            </div>

            <div className = 'wb-comments-tabs'>
                <button
                    className = { filter === 'open' ? 'active' : '' }
                    onClick = { () => setFilter('open') }
                    type = 'button'>
                    Open ({comments.filter(c => !c.parentId && !c.resolved).length})
                </button>
                <button
                    className = { filter === 'resolved' ? 'active' : '' }
                    onClick = { () => setFilter('resolved') }
                    type = 'button'>
                    Resolved ({comments.filter(c => !c.parentId && c.resolved).length})
                </button>
            </div>

            {canComment && (
                <form
                    className = 'wb-comments-new'
                    onSubmit = { handleSubmitNew }>
                    <textarea
                        onChange = { e => setBody(e.target.value) }
                        placeholder = { focusedObjectId ? 'Comment on selected object...' : 'Add a comment to the board...' }
                        rows = { 2 }
                        value = { body } />
                    <button
                        disabled = { !body.trim() }
                        type = 'submit'>Post Comment</button>
                </form>
            )}

            <div className = 'wb-comments-list'>
                {rootComments.length === 0 ? (
                    <div className = 'wb-comments-empty'>No {filter} comments yet.</div>
                ) : (
                    rootComments.map(c => {
                        const replies = repliesByParent[c.id] || [];

                        return (
                            <div
                                className = 'wb-comment-thread'
                                key = { c.id }>
                                <div className = 'wb-comment-item'>
                                    <div className = 'wb-comment-meta'>
                                        <strong>{c.authorName}</strong>
                                        <span>{new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                    <p className = 'wb-comment-body'>{c.body}</p>

                                    <div className = 'wb-comment-reactions'>
                                        {REACTION_EMOJIS.map(emoji => {
                                            const users = c.reactions?.[emoji] || [];
                                            const mine = users.includes(actorId);

                                            return (
                                                <button
                                                    className = { `wb-reaction-pill ${mine ? 'active' : ''}` }
                                                    disabled = { !canComment }
                                                    key = { emoji }
                                                    onClick = { () => onReact(c.id, emoji) }
                                                    type = 'button'>
                                                    {emoji} {users.length > 0 ? users.length : ''}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className = 'wb-comment-actions'>
                                        {canComment && (
                                            <>
                                                <button
                                                    onClick = { () => setReplyToId(c.id) }
                                                    type = 'button'>Reply</button>
                                                <button
                                                    onClick = { () => onResolve(c.id, !c.resolved) }
                                                    type = 'button'>
                                                    {c.resolved ? 'Reopen' : 'Resolve'}
                                                </button>
                                            </>
                                        )}
                                        {(c.authorId === actorId || role === 'owner') && (
                                            <button
                                                className = 'danger'
                                                onClick = { () => onDeleteComment(c.id) }
                                                type = 'button'>
                                                Delete
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {replies.map(r => (
                                    <div
                                        className = 'wb-comment-reply'
                                        key = { r.id }>
                                        <div className = 'wb-comment-meta'>
                                            <strong>{r.authorName}</strong>
                                            <span>{new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        </div>
                                        <p className = 'wb-comment-body'>{r.body}</p>
                                    </div>
                                ))}

                                {replyToId === c.id && (
                                    <div className = 'wb-comment-reply-form'>
                                        <input
                                            autoFocus = { true }
                                            onChange = { e => setReplyText(e.target.value) }
                                            onKeyDown = { e => {
                                                if (e.key === 'Enter') handleSubmitReply(c.id);
                                            } }
                                            placeholder = 'Write a reply...'
                                            value = { replyText } />
                                        <button
                                            onClick = { () => handleSubmitReply(c.id) }
                                            type = 'button'>Send</button>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </aside>
    );
};
