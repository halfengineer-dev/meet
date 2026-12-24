import { AnyAction } from 'redux';

import MiddlewareRegistry from '../base/redux/MiddlewareRegistry';
import { clientResized } from '../base/responsive-ui/actions';
import { CLOSE_CHAT, OPEN_CHAT } from '../chat/actionTypes';
import { closeChat } from '../chat/actions.any';
import { PARTICIPANTS_PANE_CLOSE, PARTICIPANTS_PANE_OPEN } from '../participants-pane/actionTypes';
import { close as closeParticipantsPane } from '../participants-pane/actions.web';

import { CLOSE_HOST_TOOLS, OPEN_HOST_TOOLS } from './actionTypes';
import { closeHostTools } from './actions';

/**
 * Coordinates the Zoom-style docked right-hand side panels so only one panel
 * (Participants, Chat, or Host tools) occupies the right sidebar at a time,
 * and triggers responsive layout recalculation when Host tools toggles.
 */
MiddlewareRegistry.register(store => next => (action: AnyAction) => {
    const state = store.getState();

    switch (action.type) {
    case OPEN_HOST_TOOLS: {
        if (state['features/chat']?.isOpen) {
            store.dispatch(closeChat());
        }
        if (state['features/participants-pane']?.isOpen) {
            store.dispatch(closeParticipantsPane());
        }
        const result = next(action);
        const { innerWidth, innerHeight } = window;

        store.dispatch(clientResized(innerWidth, innerHeight));

        return result;
    }
    case CLOSE_HOST_TOOLS: {
        const result = next(action);
        const { innerWidth, innerHeight } = window;

        store.dispatch(clientResized(innerWidth, innerHeight));

        return result;
    }
    case OPEN_CHAT: {
        if (state['features/host-tools']?.isOpen) {
            store.dispatch(closeHostTools());
        }
        if (state['features/participants-pane']?.isOpen) {
            store.dispatch(closeParticipantsPane());
        }
        break;
    }
    case PARTICIPANTS_PANE_OPEN: {
        if (state['features/host-tools']?.isOpen) {
            store.dispatch(closeHostTools());
        }
        if (state['features/chat']?.isOpen) {
            store.dispatch(closeChat());
        }
        break;
    }
    case CLOSE_CHAT:
    case PARTICIPANTS_PANE_CLOSE:
        break;
    }

    return next(action);
});
