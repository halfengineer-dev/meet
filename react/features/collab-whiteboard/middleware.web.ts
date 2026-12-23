import { AnyAction } from 'redux';

import { IStore } from '../app/types';
import { CONFERENCE_LEFT, ENDPOINT_MESSAGE_RECEIVED } from '../base/conference/actionTypes';
import { getCurrentConference } from '../base/conference/functions';
import { PARTICIPANT_JOINED } from '../base/participants/actionTypes';
import { getLocalParticipant } from '../base/participants/functions';
import MiddlewareRegistry from '../base/redux/MiddlewareRegistry';

import {
    applyRemoteOperations,
    loadWhiteboardSuccess,
    resetCollabWhiteboard,
    setSharedBoard,
    setWhiteboardOpen,
    setWhiteboardRole,
    updateBoardMeta
} from './actions';
import { COLLAB_WHITEBOARD_NAMESPACE } from './constants';

MiddlewareRegistry.register((store: IStore) => (next: Function) => (action: AnyAction) => {
    switch (action.type) {
    case CONFERENCE_LEFT: {
        store.dispatch(resetCollabWhiteboard());
        break;
    }
    case PARTICIPANT_JOINED: {
        const participant = action.participant;
        const state = store.getState();
        const wbState = (state as any)['features/collab-whiteboard'];
        const conference = getCurrentConference(state);

        if (wbState?.isOpen && wbState?.activeBoard && conference && participant?.id && !participant.local) {
            try {
                conference.sendEndpointMessage?.(participant.id, {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'board:share',
                    boardId: wbState.activeBoard.id,
                    title: wbState.activeBoard.title,
                    defaultRole: wbState.activeBoard.defaultRole || 'viewer',
                    shareNonce: wbState.sharedBoardNonce || wbState.activeBoard.id
                });
            } catch {
                // Ignore if participant datachannel not ready yet
            }
        }
        break;
    }
    case ENDPOINT_MESSAGE_RECEIVED: {
        const { data, participant } = action;

        if (!data || data.namespace !== COLLAB_WHITEBOARD_NAMESPACE) {
            break;
        }

        const state = store.getState();
        const localId = getLocalParticipant(state)?.id;
        const senderId = participant?.getId?.();

        if (senderId && localId && senderId === localId) {
            break;
        }

        const wbState = (state as any)['features/collab-whiteboard'];
        const conference = getCurrentConference(state);

        if (data.type === 'board:share' && data.boardId) {
            const nextDefaultRole = data.defaultRole || 'viewer';

            store.dispatch(setSharedBoard({
                boardId: data.boardId,
                title: data.title || null,
                defaultRole: nextDefaultRole,
                shareNonce: data.shareNonce || `${data.boardId}:${Date.now()}`
            }));
            if (wbState?.activeBoard?.id === data.boardId && wbState?.role !== 'owner') {
                store.dispatch(updateBoardMeta({ defaultRole: nextDefaultRole }));
                store.dispatch(setWhiteboardRole(nextDefaultRole));
            }
            store.dispatch(setWhiteboardOpen(true));
        } else if (data.type === 'board:collab_mode' && data.boardId && data.defaultRole) {
            store.dispatch(setSharedBoard({
                boardId: data.boardId,
                title: wbState?.sharedBoardTitle || wbState?.activeBoard?.title || null,
                defaultRole: data.defaultRole,
                shareNonce: wbState?.sharedBoardNonce || data.boardId
            }));
            if (!wbState?.activeBoard || wbState.activeBoard.id === data.boardId) {
                store.dispatch(updateBoardMeta({ defaultRole: data.defaultRole }));
                if (wbState?.role !== 'owner') {
                    store.dispatch(setWhiteboardRole(data.defaultRole));
                }
            }
        } else if (data.type === 'board:close') {
            store.dispatch(setSharedBoard({
                boardId: null,
                defaultRole: null,
                shareNonce: null,
                title: null
            }));
            store.dispatch(setWhiteboardOpen(false));
        } else if (data.type === 'wb:ops' && Array.isArray(data.operations)) {
            if (!wbState?.activeBoard || wbState.activeBoard.id === data.boardId) {
                store.dispatch(applyRemoteOperations(data.operations));
            }
        } else if (data.type === 'snapshot:request' && wbState?.activeBoard && conference && senderId) {
            // Presenter sends current document snapshot and active collaboration mode to joiner
            try {
                conference.sendEndpointMessage?.(senderId, {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'snapshot:sync',
                    board: wbState.activeBoard,
                    defaultRole: wbState.activeBoard.defaultRole || 'viewer',
                    document: wbState.document,
                    documentVersion: wbState.documentVersion
                });
            } catch {
                // Ignore
            }
        } else if (data.type === 'snapshot:sync' && data.board && data.document) {
            if (!wbState?.activeBoard || wbState.activeBoard.id === data.board.id) {
                const effectiveRole = wbState?.role === 'owner'
                    ? 'owner'
                    : (data.defaultRole || data.board.defaultRole || 'viewer');

                store.dispatch(loadWhiteboardSuccess({
                    board: {
                        ...data.board,
                        defaultRole: data.defaultRole || data.board.defaultRole || 'viewer'
                    },
                    role: effectiveRole,
                    document: data.document,
                    documentVersion: data.documentVersion || 1,
                    members: [],
                    comments: []
                }));
            }
        }
        break;
    }
    }

    return next(action);
});
