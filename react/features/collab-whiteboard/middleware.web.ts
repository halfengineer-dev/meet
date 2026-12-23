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
    setWhiteboardOpen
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
            store.dispatch(setSharedBoard({
                boardId: data.boardId,
                title: data.title || null,
                shareNonce: data.shareNonce || `${data.boardId}:${Date.now()}`
            }));
            store.dispatch(setWhiteboardOpen(true));
        } else if (data.type === 'wb:ops' && Array.isArray(data.operations)) {
            if (!wbState?.activeBoard || wbState.activeBoard.id === data.boardId) {
                store.dispatch(applyRemoteOperations(data.operations));
            }
        } else if (data.type === 'snapshot:request' && wbState?.activeBoard && conference && senderId) {
            // Host / authenticated peer sends current document snapshot to guest joiner
            try {
                conference.sendEndpointMessage?.(senderId, {
                    namespace: COLLAB_WHITEBOARD_NAMESPACE,
                    type: 'snapshot:sync',
                    board: wbState.activeBoard,
                    document: wbState.document,
                    documentVersion: wbState.documentVersion
                });
            } catch {
                // Ignore
            }
        } else if (data.type === 'snapshot:sync' && data.board && data.document) {
            if (!wbState?.activeBoard || wbState.activeBoard.id === data.board.id) {
                store.dispatch(loadWhiteboardSuccess({
                    board: data.board,
                    role: 'editor',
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
