/* eslint-disable react/jsx-no-bind */
import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { getAccessToken } from '../../auth/functions';
import { setBoardMembers, updateBoardMeta } from '../actions';
import { whiteboardApiClient } from '../api';
import { WhiteboardAccessMode, WhiteboardMember, WhiteboardMetadata, WhiteboardRole } from '../types';

interface IShareBoardModalProps {
    board: WhiteboardMetadata;
    members: WhiteboardMember[];
    onClose: () => void;
    role: WhiteboardRole;
}

export const ShareBoardModal: React.FC<IShareBoardModalProps> = ({
    board,
    members,
    onClose,
    role
}) => {
    const dispatch = useDispatch();
    const accessToken = useSelector((state: IReduxState) => getAccessToken(state));

    const [ email, setEmail ] = useState('');
    const [ inviteRole, setInviteRole ] = useState<WhiteboardRole>('editor');
    const [ error, setError ] = useState<string | null>(null);
    const [ busy, setBusy ] = useState(false);
    const [ copied, setCopied ] = useState(false);

    const isOwner = role === 'owner';

    const shareUrl = typeof window !== 'undefined'
        ? `${window.location.origin}/whiteboard/${board.id}${board.accessMode === 'link' && board.shareToken ? `?token=${board.shareToken}` : ''}`
        : '';

    const handleCopyLink = () => {
        if (!shareUrl) return;
        navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleAccessChange = async (accessMode: WhiteboardAccessMode, defaultRole: 'editor' | 'commenter' | 'viewer') => {
        if (!accessToken || !isOwner) return;
        setBusy(true);
        setError(null);
        try {
            const res = await whiteboardApiClient.updateBoard(accessToken, board.id, { accessMode, defaultRole });

            dispatch(updateBoardMeta(res.whiteboard));
        } catch (err: any) {
            setError(err?.message || 'Failed to update sharing settings');
        } finally {
            setBusy(false);
        }
    };

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!accessToken || !isOwner || !email.trim()) return;
        setBusy(true);
        setError(null);
        try {
            const res = await whiteboardApiClient.addMember(accessToken, board.id, email.trim(), inviteRole);
            const nextMembers = members.some(m => m.userId === res.member.userId)
                ? members.map(m => (m.userId === res.member.userId ? res.member : m))
                : [ ...members, res.member ];

            dispatch(setBoardMembers(nextMembers));
            setEmail('');
        } catch (err: any) {
            setError(err?.message || 'Could not invite user');
        } finally {
            setBusy(false);
        }
    };

    const handleRemoveMember = async (userId: string) => {
        if (!accessToken || !isOwner) return;
        try {
            await whiteboardApiClient.removeMember(accessToken, board.id, userId);
            dispatch(setBoardMembers(members.filter(m => m.userId !== userId)));
        } catch (err: any) {
            setError(err?.message || 'Failed to remove collaborator');
        }
    };

    return (
        <div
            className = 'wb-modal-backdrop'
            onClick = { onClose }>
            <div
                className = 'wb-modal wb-share-modal'
                onClick = { e => e.stopPropagation() }>
                <div className = 'wb-modal-header'>
                    <div>
                        <h3>Share “{board.title}”</h3>
                        <p>Manage collaborators, roles, and access permissions.</p>
                    </div>
                    <button
                        className = 'wb-modal-close'
                        onClick = { onClose }
                        type = 'button'>×</button>
                </div>

                {error && <div className = 'wb-modal-error'>{error}</div>}

                {isOwner && (
                    <form
                        className = 'wb-share-invite-form'
                        onSubmit = { handleInvite }>
                        <input
                            disabled = { busy }
                            onChange = { e => setEmail(e.target.value) }
                            placeholder = 'Invite collaborator by email...'
                            type = 'email'
                            value = { email } />
                        <select
                            disabled = { busy }
                            onChange = { e => setInviteRole(e.target.value as WhiteboardRole) }
                            value = { inviteRole }>
                            <option value = 'editor'>Editor</option>
                            <option value = 'commenter'>Commenter</option>
                            <option value = 'viewer'>Viewer</option>
                        </select>
                        <button
                            disabled = { busy || !email.trim() }
                            type = 'submit'>Invite</button>
                    </form>
                )}

                <div className = 'wb-share-section'>
                    <label>General Access</label>
                    <div className = 'wb-share-access-row'>
                        <select
                            disabled = { !isOwner || busy }
                            onChange = { e => handleAccessChange(e.target.value as WhiteboardAccessMode, board.defaultRole) }
                            value = { board.accessMode }>
                            <option value = 'private'>Private (Only Owner)</option>
                            <option value = 'invited'>Invited Users Only</option>
                            <option value = 'meeting'>Meeting Participants</option>
                            <option value = 'link'>Anyone with Authorized Link</option>
                        </select>
                        {board.accessMode !== 'private' && (
                            <select
                                disabled = { !isOwner || busy }
                                onChange = { e => handleAccessChange(board.accessMode, e.target.value as any) }
                                value = { board.defaultRole }>
                                <option value = 'editor'>Can Edit</option>
                                <option value = 'commenter'>Can Comment</option>
                                <option value = 'viewer'>Can View</option>
                            </select>
                        )}
                    </div>
                </div>

                <div className = 'wb-share-section'>
                    <label>People with Access ({members.length})</label>
                    <div className = 'wb-share-members-list'>
                        {members.map(m => (
                            <div
                                className = 'wb-share-member-row'
                                key = { m.userId }>
                                <div className = 'wb-share-member-info'>
                                    <strong>{m.name || m.email || m.userId}</strong>
                                    {m.email && <span>{m.email}</span>}
                                </div>
                                <div className = 'wb-share-member-role'>
                                    <span>{m.role}</span>
                                    {isOwner && m.userId !== board.ownerId && (
                                        <button
                                            onClick = { () => handleRemoveMember(m.userId) }
                                            title = 'Remove'
                                            type = 'button'>
                                            Remove
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className = 'wb-share-footer'>
                    <button
                        className = 'wb-btn-secondary'
                        onClick = { handleCopyLink }
                        type = 'button'>
                        {copied ? 'Link Copied!' : 'Copy Board Link'}
                    </button>
                    <button
                        className = 'wb-btn-primary'
                        onClick = { onClose }
                        type = 'button'>Done</button>
                </div>
            </div>
        </div>
    );
};
