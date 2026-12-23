/* eslint-disable react/jsx-no-bind */
import React, { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { v4 as uuidv4 } from 'uuid';

import { IReduxState } from '../../app/types';
import { getAccessToken, getActiveMeetingSession, getAuthUser } from '../../auth/functions';
import { getCurrentConference } from '../../base/conference/functions';
import { isLocalParticipantModerator } from '../../base/participants/functions';
import {
    loadWhiteboardSuccess,
    setActiveTool,
    setMeetingBoards,
    setSharedBoard,
    setWhiteboardOpen,
    setWhiteboardRole,
    updateBoardMeta
} from '../actions';
import { whiteboardApiClient } from '../api';
import { COLLAB_WHITEBOARD_METADATA_KEY, COLLAB_WHITEBOARD_NAMESPACE } from '../constants';
import { buildTemplateDocument } from '../templates';
import { WhiteboardRole, WhiteboardTool } from '../types';

import { WhiteboardWorkspace } from './WhiteboardWorkspace';

/**
 * In-meeting collaborative whiteboard overlay rendered inside Conference without
 * disrupting Jitsi audio, video, screen sharing, or conference connection state.
 *
 * @returns {JSX.Element | null}
 */
export const MeetingWhiteboardOverlay: React.FC = () => {
    const dispatch = useDispatch();
    const store = useStore<IReduxState>();

    const accessToken = useSelector(getAccessToken);
    const authUser = useSelector(getAuthUser);
    const meetingSession = useSelector(getActiveMeetingSession);
    const conference = useSelector((state: IReduxState) => getCurrentConference(state));
    const isModerator = useSelector(isLocalParticipantModerator);

    const wbState = useSelector((state: IReduxState) => (state as any)['features/collab-whiteboard']);
    const conferenceMeta = useSelector(
        (state: IReduxState) => (state['features/base/conference'].metadata as any)?.[COLLAB_WHITEBOARD_METADATA_KEY]
    );
    const roomName = useSelector((state: IReduxState) => state['features/base/conference'].room);

    const activeBoardId: string | null = wbState?.activeBoard?.id || wbState?.sharedBoardId || conferenceMeta?.boardId || null;
    const lastHandledShareKeyRef = useRef<string | null>(null);
    const lastHandledCloseKeyRef = useRef<string | null>(null);
    const prevIsOpenRef = useRef<boolean>(Boolean(wbState?.isOpen));

    const broadcastBoardShare = useCallback((boardId: string, title: string, defaultRole: WhiteboardRole = 'viewer') => {
        const shareNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const shareKey = `${boardId}:${shareNonce}`;

        // Prevent the broadcaster from double-handling their own metadata echo.
        lastHandledShareKeyRef.current = shareKey;
        dispatch(setSharedBoard({ boardId, shareNonce, title, defaultRole }));

        if (!conference) {
            return;
        }
        if (isModerator) {
            try {
                conference.getMetadataHandler()?.setMetadata(COLLAB_WHITEBOARD_METADATA_KEY, {
                    boardId,
                    title,
                    defaultRole,
                    isOpen: true,
                    shareNonce,
                    sharedBy: authUser?.id || 'host'
                });
            } catch {
                // Ignore if metadata handler unsupported
            }
        }
        try {
            conference.sendEndpointMessage?.('', {
                namespace: COLLAB_WHITEBOARD_NAMESPACE,
                type: 'board:share',
                boardId,
                title,
                defaultRole,
                shareNonce
            });
        } catch {
            // Ignore
        }
    }, [ authUser?.id, conference, dispatch, isModerator ]);

    // Auto-open shared board when a new share signal arrives, and close when presenter closes it
    useEffect(() => {
        if (conferenceMeta?.isOpen === false && conferenceMeta?.closeNonce) {
            const closeKey = `${conferenceMeta.boardId || ''}:${conferenceMeta.closeNonce}`;

            if (closeKey !== lastHandledCloseKeyRef.current) {
                lastHandledCloseKeyRef.current = closeKey;
                dispatch(setSharedBoard({ boardId: null, defaultRole: null, shareNonce: null, title: null }));
                if (wbState?.isOpen) {
                    dispatch(setWhiteboardOpen(false));
                }
            }

            return;
        }

        const incomingBoardId: string | null = wbState?.sharedBoardId
            || (conferenceMeta?.isOpen ? conferenceMeta?.boardId : null)
            || null;
        const incomingNonce: string = wbState?.sharedBoardNonce
            || conferenceMeta?.shareNonce
            || incomingBoardId
            || '';
        const incomingKey = incomingBoardId ? `${incomingBoardId}:${incomingNonce}` : null;

        if (incomingKey && incomingKey !== lastHandledShareKeyRef.current) {
            lastHandledShareKeyRef.current = incomingKey;
            if (!wbState?.isOpen) {
                dispatch(setWhiteboardOpen(true));
            }
        }

        const metaDefaultRole = conferenceMeta?.defaultRole as ('editor' | 'commenter' | 'viewer') | undefined;

        if (metaDefaultRole && wbState?.activeBoard?.id === conferenceMeta?.boardId && wbState?.role !== 'owner') {
            if (wbState?.role !== metaDefaultRole) {
                dispatch(updateBoardMeta({ defaultRole: metaDefaultRole }));
                dispatch(setWhiteboardRole(metaDefaultRole));
            }
        }
    }, [ conferenceMeta?.boardId, conferenceMeta?.closeNonce, conferenceMeta?.defaultRole, conferenceMeta?.isOpen, conferenceMeta?.shareNonce, dispatch, wbState?.activeBoard?.id, wbState?.isOpen, wbState?.role, wbState?.sharedBoardId, wbState?.sharedBoardNonce ]);

    const refreshMeetingBoards = useCallback(async () => {
        if (!accessToken || !(meetingSession?.publicRoomId || roomName)) return;
        try {
            const res = await whiteboardApiClient.listMeetingBoards(
                accessToken,
                meetingSession?.publicRoomId || roomName || ''
            );

            dispatch(setMeetingBoards(res.whiteboards || []));
        } catch {
            // Ignore transient
        }
    }, [ accessToken, dispatch, meetingSession?.publicRoomId, roomName ]);

    useEffect(() => {
        if (wbState?.isOpen) {
            refreshMeetingBoards();
        }
    }, [ refreshMeetingBoards, wbState?.isOpen ]);

    const createAndShareBoard = useCallback(async (opts?: {
        initialTool?: WhiteboardTool;
        templateId?: string;
        title?: string;
    }) => {
        const publicRoom = meetingSession?.publicRoomId || roomName || '';
        const meetingTitle = meetingSession?.title || 'Meeting';

        if (!accessToken) {
            // Guest fallback board
            const guestBoardId = uuidv4();
            const title = opts?.title || `${meetingTitle} — Whiteboard`;
            const doc = opts?.templateId ? buildTemplateDocument(opts.templateId, 'guest') : undefined;

            dispatch(loadWhiteboardSuccess({
                board: {
                    id: guestBoardId,
                    title,
                    ownerId: 'guest',
                    accessMode: 'meeting',
                    defaultRole: 'viewer',
                    objectCount: 0,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                },
                role: 'owner',
                document: doc || { schemaVersion: 1, gridMode: 'dots', snapToGrid: false, backgroundColor: '#f8fafc', objects: {} },
                documentVersion: 1,
                members: [],
                comments: []
            }));
            if (opts?.initialTool) dispatch(setActiveTool(opts.initialTool));
            dispatch(setWhiteboardOpen(true));
            broadcastBoardShare(guestBoardId, title, 'viewer');

            return;
        }

        const initialDoc = opts?.templateId
            ? buildTemplateDocument(opts.templateId, authUser?.id || 'local')
            : undefined;

        const res = await whiteboardApiClient.createBoard(accessToken, {
            title: opts?.title || `${meetingTitle} — Whiteboard`,
            meetingId: meetingSession?.meetingId || null,
            roomId: publicRoom || null,
            accessMode: 'meeting',
            defaultRole: 'viewer',
            templateId: opts?.templateId || null,
            initialDocument: initialDoc
        });

        dispatch(loadWhiteboardSuccess({
            board: res.whiteboard,
            role: 'owner',
            document: res.document.serializedDocument,
            documentVersion: res.document.version,
            members: [],
            comments: []
        }));

        if (opts?.initialTool) {
            dispatch(setActiveTool(opts.initialTool));
        }
        dispatch(setWhiteboardOpen(true));
        refreshMeetingBoards();

        // Share board with all meeting participants (presenter-only by default)
        broadcastBoardShare(res.whiteboard.id, res.whiteboard.title, res.whiteboard.defaultRole || 'viewer');
    }, [ accessToken, authUser?.id, broadcastBoardShare, dispatch, meetingSession?.meetingId, meetingSession?.publicRoomId, meetingSession?.title, refreshMeetingBoards, roomName ]);

    // When owner re-opens an already created board, re-broadcast it so all participants see it
    useEffect(() => {
        const wasOpen = prevIsOpenRef.current;
        const nowOpen = Boolean(wbState?.isOpen);

        prevIsOpenRef.current = nowOpen;
        if (!wasOpen && nowOpen && wbState?.activeBoard?.id && wbState?.role === 'owner') {
            const expectedKey = `${wbState.activeBoard.id}:${wbState?.sharedBoardNonce || ''}`;

            if (lastHandledShareKeyRef.current !== expectedKey) {
                broadcastBoardShare(
                    wbState.activeBoard.id,
                    wbState.activeBoard.title,
                    wbState.activeBoard.defaultRole || 'viewer'
                );
            }
        }
    }, [ broadcastBoardShare, wbState?.activeBoard?.defaultRole, wbState?.activeBoard?.id, wbState?.activeBoard?.title, wbState?.isOpen, wbState?.role, wbState?.sharedBoardNonce ]);

    // Automatically provision first meeting board when opened without an active boardId
    useEffect(() => {
        if (wbState?.isOpen && !activeBoardId && !wbState?.isLoading) {
            createAndShareBoard();
        }
    }, [ activeBoardId, createAndShareBoard, wbState?.isLoading, wbState?.isOpen ]);

    if (!wbState?.isOpen) {
        return null;
    }

    const handleSwitchBoard = async (nextBoardId: string) => {
        if (!accessToken) return;
        const data = await whiteboardApiClient.getBoard(accessToken, nextBoardId);

        dispatch(loadWhiteboardSuccess({
            board: data.whiteboard,
            role: data.role,
            document: data.document.serializedDocument,
            documentVersion: data.document.version,
            members: data.members,
            comments: data.comments
        }));
        broadcastBoardShare(data.whiteboard.id, data.whiteboard.title, data.whiteboard.defaultRole || 'viewer');
    };

    const handleToggleCollaboration = async (allowEveryone: boolean) => {
        const targetBoardId = activeBoardId || wbState?.activeBoard?.id;

        if (!targetBoardId || wbState?.role !== 'owner') {
            return;
        }
        const nextDefaultRole: WhiteboardRole = allowEveryone ? 'editor' : 'viewer';

        dispatch(updateBoardMeta({ defaultRole: nextDefaultRole }));
        if (accessToken) {
            try {
                await whiteboardApiClient.updateBoard(accessToken, targetBoardId, { defaultRole: nextDefaultRole });
            } catch {
                // Keep real-time meeting broadcast even on transient error
            }
        }
        if (conference) {
            if (isModerator) {
                try {
                    conference.getMetadataHandler()?.setMetadata(COLLAB_WHITEBOARD_METADATA_KEY, {
                        ...(conferenceMeta || {}),
                        boardId: targetBoardId,
                        title: wbState?.activeBoard?.title || conferenceMeta?.title || 'Whiteboard',
                        defaultRole: nextDefaultRole,
                        isOpen: true,
                        sharedBy: authUser?.id || 'host'
                    });
                } catch {
                    // Ignore
                }
            }
            try {
                conference.sendEndpointMessage?.('', {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'board:collab_mode',
                    boardId: targetBoardId,
                    defaultRole: nextDefaultRole
                });
            } catch {
                // Ignore
            }
        }
    };

    const handleReturnToMeeting = () => {
        const closeNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const closeKey = `${activeBoardId || ''}:${closeNonce}`;

        lastHandledCloseKeyRef.current = closeKey;
        dispatch(setSharedBoard({ boardId: null, defaultRole: null, shareNonce: null, title: null }));
        if (conference) {
            if (isModerator) {
                try {
                    conference.getMetadataHandler()?.setMetadata(COLLAB_WHITEBOARD_METADATA_KEY, {
                        ...(conferenceMeta || {}),
                        boardId: activeBoardId,
                        closeNonce,
                        isOpen: false
                    });
                } catch {
                    // Ignore
                }
            }
            try {
                conference.sendEndpointMessage?.('', {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'board:close',
                    boardId: activeBoardId,
                    closeNonce
                });
            } catch {
                // Ignore
            }
        }
        dispatch(setWhiteboardOpen(false));
    };

    return (
        <div
            className = 'wb-meeting-overlay'
            data-testid = 'meeting-whiteboard-overlay'>
            <WhiteboardWorkspace
                boardId = { activeBoardId }
                inMeeting = { true }
                meetingTitle = { meetingSession?.title || store.getState()['features/base/conference'].subject || 'Active Meeting' }
                onCloseMeetingWhiteboard = { handleReturnToMeeting }
                onCreateNewBoard = { () => createAndShareBoard() }
                onSwitchBoard = { handleSwitchBoard }
                onToggleCollaboration = { handleToggleCollaboration } />
        </div>
    );
};
