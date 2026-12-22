/* eslint-disable react/jsx-no-bind */
import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../app/types';
import { getAccessToken, getActiveMeetingSession, getAuthUser } from '../../auth/functions';
import { getCurrentConference } from '../../base/conference/functions';
import { isLocalParticipantModerator } from '../../base/participants/functions';
import { setOverflowMenuVisible } from '../../toolbox/actions.web';
import { loadWhiteboardSuccess, setActiveTool, setWhiteboardOpen } from '../actions';
import { whiteboardApiClient } from '../api';
import { COLLAB_WHITEBOARD_METADATA_KEY, COLLAB_WHITEBOARD_NAMESPACE } from '../constants';
import { buildTemplateDocument } from '../templates';
import { WhiteboardTool } from '../types';

interface ICollabMenuOption {
    description: string;
    id: string;
    label: string;
    templateId?: string;
    tool?: WhiteboardTool;
}

const COLLAB_MENU_OPTIONS: ICollabMenuOption[] = [
    { id: 'whiteboard', label: 'Whiteboard', description: 'Open blank collaborative canvas', tool: 'select' },
    { id: 'drawing', label: 'Drawing', description: 'Freehand pen & sketch tools', tool: 'pen' },
    { id: 'diagram', label: 'Diagram', description: 'Editable flowchart & connectors', templateId: 'flowchart' },
    { id: 'mindmap', label: 'Mind map', description: 'Central topic & auto-layout branches', templateId: 'mind_map' },
    { id: 'sticky', label: 'Sticky notes', description: 'Brainstorm with color sticky notes', tool: 'sticky' },
    { id: 'table', label: 'Data table', description: 'Virtualized collaborative table', tool: 'table' },
    { id: 'kanban', label: 'Kanban board', description: 'Drag-and-drop workflow columns', tool: 'kanban' },
    { id: 'timeline', label: 'Timeline', description: 'Schedule tasks & dependencies', tool: 'timeline' },
    { id: 'icebreaker', label: 'Icebreaker', description: 'Team brainstorming & voting board', templateId: 'brainstorming' }
];

export const MeetingCollaborateMenu: React.FC<{ onClose: () => void; }> = ({ onClose }) => {
    const dispatch = useDispatch();
    const accessToken = useSelector(getAccessToken);
    const authUser = useSelector(getAuthUser);
    const meetingSession = useSelector(getActiveMeetingSession);
    const conference = useSelector((state: IReduxState) => getCurrentConference(state));
    const isModerator = useSelector(isLocalParticipantModerator);
    const roomName = useSelector((state: IReduxState) => state['features/base/conference'].room);
    const [ busyId, setBusyId ] = useState<string | null>(null);

    const handleLaunch = async (opt: ICollabMenuOption) => {
        setBusyId(opt.id);
        try {
            if (accessToken) {
                const publicRoom = meetingSession?.publicRoomId || roomName || '';
                const meetingTitle = meetingSession?.title || 'Meeting';
                const initialDocument = opt.templateId
                    ? buildTemplateDocument(opt.templateId, authUser?.id || 'local')
                    : undefined;

                const res = await whiteboardApiClient.createBoard(accessToken, {
                    title: `${meetingTitle} — ${opt.label}`,
                    meetingId: meetingSession?.meetingId || null,
                    roomId: publicRoom || null,
                    accessMode: 'meeting',
                    defaultRole: 'editor',
                    templateId: opt.templateId || null,
                    initialDocument
                });

                dispatch(loadWhiteboardSuccess({
                    board: res.whiteboard,
                    role: 'owner',
                    document: res.document.serializedDocument,
                    documentVersion: res.document.version,
                    members: [],
                    comments: []
                }));

                if (conference && isModerator) {
                    try {
                        conference.getMetadataHandler()?.setMetadata(COLLAB_WHITEBOARD_METADATA_KEY, {
                            boardId: res.whiteboard.id,
                            title: res.whiteboard.title,
                            isOpen: true,
                            sharedBy: authUser?.id || 'host'
                        });
                    } catch {
                        // Ignore
                    }
                }
                if (conference) {
                    try {
                        conference.sendEndpointMessage?.('', {
                            namespace: COLLAB_WHITEBOARD_NAMESPACE,
                            type: 'board:share',
                            boardId: res.whiteboard.id,
                            title: res.whiteboard.title
                        });
                    } catch {
                        // Ignore
                    }
                }
            }

            if (opt.tool) {
                dispatch(setActiveTool(opt.tool));
            }
            dispatch(setWhiteboardOpen(true));
            dispatch(setOverflowMenuVisible(false));
            onClose();
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div
            className = 'wb-meeting-collab-popover'
            onClick = { e => e.stopPropagation() }>
            <div className = 'wb-meeting-collab-head'>
                <strong>Collaborate on Whiteboard</strong>
                <span>Meeting stays live with audio & video</span>
            </div>
            <div className = 'wb-meeting-collab-grid'>
                {COLLAB_MENU_OPTIONS.map(opt => (
                    <button
                        className = 'wb-meeting-collab-item'
                        disabled = { busyId !== null }
                        key = { opt.id }
                        onClick = { () => handleLaunch(opt) }
                        type = 'button'>
                        <strong>{opt.label}</strong>
                        <span>{busyId === opt.id ? 'Opening...' : opt.description}</span>
                    </button>
                ))}
            </div>
        </div>
    );
};
