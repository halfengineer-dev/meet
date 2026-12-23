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
    setWhiteboardOpen
} from '../actions';
import { whiteboardApiClient } from '../api';
import { COLLAB_WHITEBOARD_METADATA_KEY, COLLAB_WHITEBOARD_NAMESPACE } from '../constants';
import { buildTemplateDocument } from '../templates';
import { WhiteboardTool } from '../types';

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
    const prevIsOpenRef = useRef<boolean>(Boolean(wbState?.isOpen));

    const broadcastBoardShare = useCallback((boardId: string, title: string) => {
        const shareNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const shareKey = `${boardId}:${shareNonce}`;

        // Prevent the broadcaster from double-handling their own metadata echo.
        lastHandledShareKeyRef.current = shareKey;
        dispatch(setSharedBoard({ boardId, shareNonce, title }));

        if (!conference) {
            return;
        }
        if (isModerator) {
            try {
                conference.getMetadataHandler()?.setMetadata(COLLAB_WHITEBOARD_METADATA_KEY, {
                    boardId,
                    title,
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
                shareNonce
            });
        } catch {
            // Ignore
        }
    }, [ authUser?.id, conference, dispatch, isModerator ]);

    // Auto-open shared board ONLY when a new share signal arrives (never re-open after user closes it)
    useEffect(() => {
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
    }, [ conferenceMeta?.boardId, conferenceMeta?.isOpen, conferenceMeta?.shareNonce, dispatch, wbState?.isOpen, wbState?.sharedBoardId, wbState?.sharedBoardNonce ]);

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
                    defaultRole: 'editor',
                    objectCount: 0,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                },
                role: 'editor',
                document: doc || { schemaVersion: 1, gridMode: 'dots', snapToGrid: false, backgroundColor: '#f8fafc', objects: {} },
                documentVersion: 1,
                members: [],
                comments: []
            }));
            if (opts?.initialTool) dispatch(setActiveTool(opts.initialTool));
            dispatch(setWhiteboardOpen(true));
            broadcastBoardShare(guestBoardId, title);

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
            defaultRole: 'editor',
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

        // Share board with all meeting participants via Jitsi metadata & endpoint message
        broadcastBoardShare(res.whiteboard.id, res.whiteboard.title);
    }, [ accessToken, authUser?.id, broadcastBoardShare, dispatch, meetingSession?.meetingId, meetingSession?.publicRoomId, meetingSession?.title, refreshMeetingBoards ]);

    // When local user re-opens an already created board, re-broadcast it so all participants see it
    useEffect(() => {
        const wasOpen = prevIsOpenRef.current;
        const nowOpen = Boolean(wbState?.isOpen);

        prevIsOpenRef.current = nowOpen;
        if (!wasOpen && nowOpen && wbState?.activeBoard?.id) {
            const expectedKey = `${wbState.activeBoard.id}:${wbState?.sharedBoardNonce || ''}`;

            if (lastHandledShareKeyRef.current !== expectedKey) {
                broadcastBoardShare(wbState.activeBoard.id, wbState.activeBoard.title);
            }
        }
    }, [ broadcastBoardShare, wbState?.activeBoard?.id, wbState?.activeBoard?.title, wbState?.isOpen, wbState?.sharedBoardNonce ]);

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
        broadcastBoardShare(data.whiteboard.id, data.whiteboard.title);
    };

    const handleReturnToMeeting = () => {
        if (conference && isModerator && conferenceMeta?.boardId) {
            try {
                conference.getMetadataHandler()?.setMetadata(COLLAB_WHITEBOARD_METADATA_KEY, {
                    ...conferenceMeta,
                    isOpen: false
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
                onSwitchBoard = { handleSwitchBoard } />
        </div>
    );
};
