import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { v4 as uuidv4 } from 'uuid';

import { IReduxState } from '../app/types';
import { getAccessToken, getAuthUser } from '../auth/functions';
import { getCurrentConference } from '../base/conference/functions';
import { getLocalParticipant } from '../base/participants/functions';

import {
    applyLocalOperations,
    applyRemoteOperations,
    loadWhiteboardSuccess,
    redoWhiteboard,
    removeComment,
    setBoardMembers,
    setCollaborators,
    setComments,
    setDocumentVersion,
    setSaveStatus,
    setWhiteboardError,
    setWhiteboardLoading,
    undoWhiteboard,
    updateRemoteCursor,
    upsertComment
} from './actions';
import { whiteboardApiClient } from './api';
import { COLLAB_WHITEBOARD_NAMESPACE } from './constants';
import {
    buildInverseOperation,
    createEmptyDocument,
    nextHlc,
    refreshOpsTimestamps
} from './crdt';
import { getWhiteboardActorInfo } from './functions';
import { WhiteboardSocketClient } from './socketClient';
import { buildTemplateDocument } from './templates';
import {
    SerializedWhiteboardDocument,
    WhiteboardComment,
    WhiteboardOperation
} from './types';

interface IUseWhiteboardSessionOptions {
    boardId: string | null;
    inMeeting?: boolean;
    shareToken?: string | null;
}

export function useWhiteboardSession({ boardId, inMeeting = false, shareToken = null }: IUseWhiteboardSessionOptions) {
    const dispatch = useDispatch();
    const store = useStore<IReduxState>();

    const accessToken = useSelector(getAccessToken);
    const authUser = useSelector(getAuthUser);
    const conference = useSelector((state: IReduxState) => getCurrentConference(state));
    const localParticipant = useSelector(getLocalParticipant);

    const socketRef = useRef<WhiteboardSocketClient | null>(null);
    const pendingOpsRef = useRef<WhiteboardOperation[]>([]);
    const autosaveTimerRef = useRef<number | null>(null);
    const cursorThrottleRef = useRef<number>(0);
    const joinedBoardIdRef = useRef<string | null>(null);

    const { actorId, actorName } = getWhiteboardActorInfo(store.getState());

    // Flush queued operations over Socket.IO or REST
    const flushPendingOperations = useCallback(async () => {
        const currentBoardId = joinedBoardIdRef.current;

        if (!currentBoardId || !accessToken || pendingOpsRef.current.length === 0) {
            return;
        }

        const batch = [ ...pendingOpsRef.current ];

        pendingOpsRef.current = [];
        dispatch(setSaveStatus('saving'));

        try {
            if (socketRef.current?.isConnected()) {
                const res = await socketRef.current.emitWithAck('wb:op', {
                    boardId: currentBoardId,
                    operations: batch,
                    token: shareToken
                });

                if (res?.ok) {
                    if (res.documentVersion) {
                        dispatch(setDocumentVersion(res.documentVersion));
                    }
                    dispatch(setSaveStatus('saved'));

                    return;
                }
                throw new Error(res?.error || 'Operation rejected');
            }

            const restRes = await whiteboardApiClient.applyOperations(
                accessToken,
                currentBoardId,
                batch,
                shareToken
            );

            dispatch(setDocumentVersion(restRes.documentVersion));
            dispatch(setSaveStatus('saved'));
        } catch (err: any) {
            // Re-queue operations if network error (do not silently drop!)
            if (!err?.status || err.status >= 500 || err.message?.includes('Socket')) {
                pendingOpsRef.current = [ ...batch, ...pendingOpsRef.current ].slice(-200);
                dispatch(setSaveStatus(navigator.onLine ? 'error' : 'offline'));
            } else {
                dispatch(setWhiteboardError(err?.message || 'Permission or validation error'));
                dispatch(setSaveStatus('error'));
            }
        }
    }, [ accessToken, dispatch, shareToken ]);

    // Periodic / debounced recovery checkpoint
    const scheduleCheckpointSave = useCallback(() => {
        if (autosaveTimerRef.current !== null) {
            window.clearTimeout(autosaveTimerRef.current);
        }
        autosaveTimerRef.current = window.setTimeout(async () => {
            autosaveTimerRef.current = null;
            const currentBoardId = joinedBoardIdRef.current;

            if (!currentBoardId || !accessToken) return;
            await flushPendingOperations();

            const wbState = (store.getState() as any)['features/collab-whiteboard'];

            if (wbState?.role === 'owner' || wbState?.role === 'editor') {
                try {
                    const res = await whiteboardApiClient.saveDocumentSnapshot(
                        accessToken,
                        currentBoardId,
                        wbState.document,
                        shareToken
                    );

                    dispatch(setDocumentVersion(res.version));
                    dispatch(setSaveStatus('saved'));
                } catch {
                    // Already tracked by saveStatus
                }
            }
        }, 2500);
    }, [ accessToken, dispatch, flushPendingOperations, shareToken, store ]);

    // Load board & establish real-time Socket.IO session
    const loadAndConnect = useCallback(async () => {
        if (!boardId) return;
        joinedBoardIdRef.current = boardId;
        dispatch(setWhiteboardLoading(true));
        dispatch(setWhiteboardError(null));

        // Guest in-meeting fallback (no Faceonn accessToken, uses Jitsi BridgeChannel)
        if (!accessToken) {
            if (inMeeting && conference) {
                const guestDoc = createEmptyDocument();

                dispatch(loadWhiteboardSuccess({
                    board: {
                        id: boardId,
                        title: 'Meeting Whiteboard — Faceonn',
                        ownerId: '',
                        accessMode: 'meeting',
                        defaultRole: 'editor',
                        objectCount: 0,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    },
                    role: 'editor',
                    document: guestDoc,
                    documentVersion: 1,
                    members: [],
                    comments: []
                }));
                try {
                    const reqPayload = {
                        namespace: COLLAB_WHITEBOARD_NAMESPACE,
                        type: 'snapshot:request',
                        boardId
                    };

                    conference.sendEndpointMessage?.('', reqPayload);
                } catch {
                    // Ignore
                }

                return;
            }
            dispatch(setWhiteboardLoading(false));
            dispatch(setWhiteboardError('Please sign in to access this whiteboard.'));

            return;
        }

        try {
            const data = await whiteboardApiClient.getBoard(accessToken, boardId, shareToken);

            dispatch(loadWhiteboardSuccess({
                board: data.whiteboard,
                role: data.role,
                document: data.document.serializedDocument,
                documentVersion: data.document.version,
                members: data.members,
                comments: data.comments
            }));

            // Connect Socket.IO
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
            const client = new WhiteboardSocketClient(isConn => {
                if (!isConn) {
                    dispatch(setSaveStatus(navigator.onLine ? 'syncing' : 'offline'));
                } else {
                    dispatch(setSaveStatus('syncing'));
                    client.emitWithAck('wb:join', { boardId, token: shareToken })
                        .then(joinRes => {
                            if (joinRes?.ok) {
                                if (joinRes.collaborators) {
                                    dispatch(setCollaborators(joinRes.collaborators));
                                }
                                if (joinRes.comments) {
                                    dispatch(setComments(joinRes.comments));
                                }
                                // Catch up missed operations if reconnecting
                                const curVer = (store.getState() as any)['features/collab-whiteboard']?.documentVersion || 1;

                                if (joinRes.document?.version > curVer) {
                                    client.emitWithAck('wb:sync', { boardId, sinceVersion: curVer })
                                        .then(syncRes => {
                                            if (syncRes?.ok && syncRes.serializedDocument) {
                                                dispatch(loadWhiteboardSuccess({
                                                    board: data.whiteboard,
                                                    role: syncRes.role || data.role,
                                                    document: syncRes.serializedDocument,
                                                    documentVersion: syncRes.documentVersion,
                                                    members: data.members,
                                                    comments: syncRes.comments || data.comments
                                                }));
                                            }
                                        })
                                        .catch(() => undefined);
                                }
                                flushPendingOperations().then(() => dispatch(setSaveStatus('saved')));
                            }
                        })
                        .catch(() => {
                            dispatch(setSaveStatus('error'));
                        });
                }
            });

            socketRef.current = client;

            client.on('wb:op', payload => {
                if (payload?.boardId !== boardId || payload?.actorId === authUser?.id) return;
                dispatch(applyRemoteOperations(payload.operations || [], payload.documentVersion));
            });

            client.on('wb:presence', payload => {
                if (payload?.boardId !== boardId) return;
                dispatch(setCollaborators(payload.collaborators || []));
            });

            client.on('wb:cursor', payload => {
                if (payload?.boardId !== boardId || payload?.userId === authUser?.id) return;
                dispatch(updateRemoteCursor(payload));
            });

            client.on('wb:comment', payload => {
                if (payload?.boardId !== boardId) return;
                if (payload.action === 'delete' && payload.commentId) {
                    dispatch(removeComment(payload.commentId));
                } else if (payload.comment) {
                    dispatch(upsertComment(payload.comment));
                }
            });

            client.connect(accessToken);
        } catch (err: any) {
            // If presenter created an in-meeting ephemeral/guest board (404 on REST), sync via BridgeChannel
            if (inMeeting && conference && err?.status === 404) {
                const wbMeta = (store.getState() as any)['features/collab-whiteboard'];
                const sharedDefaultRole = wbMeta?.sharedBoardDefaultRole || 'viewer';

                dispatch(loadWhiteboardSuccess({
                    board: {
                        id: boardId,
                        title: wbMeta?.sharedBoardTitle || 'Meeting Whiteboard — Faceonn',
                        ownerId: '',
                        accessMode: 'meeting',
                        defaultRole: sharedDefaultRole,
                        objectCount: 0,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    },
                    role: wbMeta?.role === 'owner' ? 'owner' : sharedDefaultRole,
                    document: createEmptyDocument(),
                    documentVersion: 1,
                    members: [],
                    comments: []
                }));
                try {
                    conference.sendEndpointMessage?.('', {
                        namespace: COLLAB_WHITEBOARD_NAMESPACE,
                        type: 'snapshot:request',
                        boardId
                    });
                } catch {
                    // Ignore
                }

                return;
            }
            dispatch(setWhiteboardLoading(false));
            dispatch(setWhiteboardError(err?.message || 'Failed to load whiteboard'));
        }
    }, [ accessToken, authUser?.id, boardId, conference, dispatch, flushPendingOperations, inMeeting, shareToken, store ]);

    useEffect(() => {
        loadAndConnect();

        return () => {
            if (autosaveTimerRef.current !== null) {
                window.clearTimeout(autosaveTimerRef.current);
                autosaveTimerRef.current = null;
            }
            if (socketRef.current) {
                if (joinedBoardIdRef.current) {
                    socketRef.current.emit('wb:leave', { boardId: joinedBoardIdRef.current });
                }
                socketRef.current.disconnect();
                socketRef.current = null;
            }
            joinedBoardIdRef.current = null;
        };
    }, [ loadAndConnect ]);

    // Online/offline browser listeners
    useEffect(() => {
        const onOnline = () => {
            flushPendingOperations();
        };
        const onOffline = () => {
            dispatch(setSaveStatus('offline'));
        };

        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);

        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
        };
    }, [ dispatch, flushPendingOperations ]);

    // Apply local operations optimistically + sync over Socket.IO / Jitsi BridgeChannel
    const commitOperations = useCallback((ops: WhiteboardOperation[], recordHistory = true) => {
        const wbState = (store.getState() as any)['features/collab-whiteboard'];

        if (!wbState || (wbState.role !== 'owner' && wbState.role !== 'editor')) return;

        const prevDoc: SerializedWhiteboardDocument = wbState.document;
        const inverseOps: WhiteboardOperation[] = [];
        let runningDoc = prevDoc;

        for (const op of ops) {
            const inv = buildInverseOperation(runningDoc, op, actorId);

            if (inv) inverseOps.unshift(inv);
            // Advance runningDoc for accurate multi-op inverse
            runningDoc = { ...runningDoc };
        }

        dispatch(applyLocalOperations(ops, inverseOps, recordHistory));

        if (accessToken && joinedBoardIdRef.current) {
            pendingOpsRef.current.push(...ops);
            dispatch(setSaveStatus('saving'));
            flushPendingOperations();
            scheduleCheckpointSave();
        }

        // Mirror over Jitsi BridgeChannel when inside an active meeting (for guest sync)
        if (inMeeting && conference) {
            try {
                conference.sendEndpointMessage?.('', {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'wb:ops',
                    boardId: joinedBoardIdRef.current,
                    actorId: localParticipant?.id || actorId,
                    operations: ops
                });
            } catch {
                // Ignore if data channel not open
            }
        }
    }, [ accessToken, actorId, conference, dispatch, flushPendingOperations, inMeeting, localParticipant?.id, scheduleCheckpointSave, store ]);

    const handleUndo = useCallback(() => {
        const wbState = (store.getState() as any)['features/collab-whiteboard'];

        if (!wbState || wbState.undoStack.length === 0) return;
        const entry = wbState.undoStack[wbState.undoStack.length - 1];
        const freshInverse = refreshOpsTimestamps(entry.inverseOps, actorId);

        dispatch(undoWhiteboard(actorId, freshInverse));
        if (accessToken && joinedBoardIdRef.current) {
            pendingOpsRef.current.push(...freshInverse);
            flushPendingOperations();
        }
        if (inMeeting && conference) {
            try {
                conference.sendEndpointMessage?.('', {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'wb:ops',
                    boardId: joinedBoardIdRef.current,
                    actorId: localParticipant?.id || actorId,
                    operations: freshInverse
                });
            } catch {
                // Ignore
            }
        }
    }, [ accessToken, actorId, conference, dispatch, flushPendingOperations, inMeeting, localParticipant?.id, store ]);

    const handleRedo = useCallback(() => {
        const wbState = (store.getState() as any)['features/collab-whiteboard'];

        if (!wbState || wbState.redoStack.length === 0) return;
        const entry = wbState.redoStack[wbState.redoStack.length - 1];
        const freshForward = refreshOpsTimestamps(entry.forwardOps, actorId);

        dispatch(redoWhiteboard(actorId, freshForward));
        if (accessToken && joinedBoardIdRef.current) {
            pendingOpsRef.current.push(...freshForward);
            flushPendingOperations();
        }
        if (inMeeting && conference) {
            try {
                conference.sendEndpointMessage?.('', {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'wb:ops',
                    boardId: joinedBoardIdRef.current,
                    actorId: localParticipant?.id || actorId,
                    operations: freshForward
                });
            } catch {
                // Ignore
            }
        }
    }, [ accessToken, actorId, conference, dispatch, flushPendingOperations, inMeeting, localParticipant?.id, store ]);

    const sendCursorUpdate = useCallback((cursor: { x: number; y: number; } | null, selectedIds?: string[], activity?: string | null) => {
        const now = Date.now();

        if (cursor && now - cursorThrottleRef.current < 40) return;
        cursorThrottleRef.current = now;

        if (socketRef.current?.isConnected() && joinedBoardIdRef.current) {
            socketRef.current.emit('wb:cursor', {
                boardId: joinedBoardIdRef.current,
                cursor,
                selectedIds,
                activity
            });
        }
    }, []);

    const submitComment = useCallback(async (payload: {
        body: string;
        objectId?: string | null;
        parentId?: string | null;
        x?: number;
        y?: number;
    }) => {
        const currentBoardId = joinedBoardIdRef.current;

        if (!currentBoardId || !accessToken) return null;

        if (socketRef.current?.isConnected()) {
            const res = await socketRef.current.emitWithAck('wb:comment', {
                boardId: currentBoardId,
                action: 'add',
                ...payload,
                token: shareToken
            });

            if (res?.ok && res.comment) {
                dispatch(upsertComment(res.comment));

                return res.comment as WhiteboardComment;
            }
        }

        const res = await whiteboardApiClient.addComment(accessToken, currentBoardId, {
            ...payload,
            token: shareToken
        });

        dispatch(upsertComment(res.comment));

        return res.comment;
    }, [ accessToken, dispatch, shareToken ]);

    const resolveComment = useCallback(async (commentId: string, resolved: boolean) => {
        const currentBoardId = joinedBoardIdRef.current;

        if (!currentBoardId || !accessToken) return;
        if (socketRef.current?.isConnected()) {
            const res = await socketRef.current.emitWithAck('wb:comment', {
                boardId: currentBoardId,
                action: 'resolve',
                commentId,
                resolved
            });

            if (res?.ok && res.comment) {
                dispatch(upsertComment(res.comment));

                return;
            }
        }
        const res = await whiteboardApiClient.updateComment(accessToken, currentBoardId, commentId, { resolved });

        dispatch(upsertComment(res.comment));
    }, [ accessToken, dispatch ]);

    const deleteComment = useCallback(async (commentId: string) => {
        const currentBoardId = joinedBoardIdRef.current;

        if (!currentBoardId || !accessToken) return;
        if (socketRef.current?.isConnected()) {
            const res = await socketRef.current.emitWithAck('wb:comment', {
                boardId: currentBoardId,
                action: 'delete',
                commentId
            });

            if (res?.ok) {
                dispatch(removeComment(commentId));

                return;
            }
        }
        await whiteboardApiClient.deleteComment(accessToken, currentBoardId, commentId);
        dispatch(removeComment(commentId));
    }, [ accessToken, dispatch ]);

    const reactToComment = useCallback(async (commentId: string, emoji: string) => {
        const currentBoardId = joinedBoardIdRef.current;

        if (!currentBoardId || !accessToken) return;
        if (socketRef.current?.isConnected()) {
            const res = await socketRef.current.emitWithAck('wb:comment', {
                boardId: currentBoardId,
                action: 'react',
                commentId,
                emoji
            });

            if (res?.ok && res.comment) {
                dispatch(upsertComment(res.comment));

                return;
            }
        }
        const res = await whiteboardApiClient.toggleReaction(accessToken, currentBoardId, commentId, emoji);

        dispatch(upsertComment(res.comment));
    }, [ accessToken, dispatch ]);

    const insertTemplate = useCallback((templateId: string, offsetX = 0, offsetY = 0) => {
        const templateDoc = buildTemplateDocument(templateId, actorId);
        const hlc = nextHlc(actorId);
        const ops: WhiteboardOperation[] = Object.values(templateDoc.objects).map(obj => ({
            opId: uuidv4(),
            type: 'upsert_object',
            objectId: obj.id,
            object: {
                ...obj,
                x: obj.x + offsetX,
                y: obj.y + offsetY,
                createdByName: actorName,
                _hlc: hlc
            },
            hlc
        }));

        if (ops.length > 0) {
            commitOperations(ops, true);
        }
    }, [ actorId, actorName, commitOperations ]);

    const refreshMembers = useCallback(async () => {
        const currentBoardId = joinedBoardIdRef.current;

        if (!currentBoardId || !accessToken) return;
        const res = await whiteboardApiClient.getBoard(accessToken, currentBoardId, shareToken);

        dispatch(setBoardMembers(res.members));
    }, [ accessToken, dispatch, shareToken ]);

    return {
        actorId,
        actorName,
        commitOperations,
        deleteComment,
        flushPendingOperations,
        handleRedo,
        handleUndo,
        insertTemplate,
        reactToComment,
        refreshMembers,
        reloadBoard: loadAndConnect,
        resolveComment,
        sendCursorUpdate,
        submitComment
    };
}
