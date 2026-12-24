import MiddlewareRegistry from '../redux/MiddlewareRegistry';

import { CONNECTION_DISCONNECTED, CONNECTION_FAILED, CONNECTION_WILL_CONNECT } from './actionTypes';
import { installMobileConnectionResilience } from './mobileResilience.web';

/**
 * The feature announced so we can distinguish jibri participants.
 *
 * @type {string}
 */
export const DISCO_JIBRI_FEATURE = 'http://jitsi.org/protocol/jibri';

let cleanupConnectionResilience: (() => void) | undefined;

MiddlewareRegistry.register(({ getState }) => next => action => {
    switch (action.type) {
    case CONNECTION_WILL_CONNECT: {
        const { connection } = action;
        const { iAmRecorder } = getState()['features/base/config'];

        if (iAmRecorder) {
            connection.addFeature(DISCO_JIBRI_FEATURE);
        }

        cleanupConnectionResilience?.();
        cleanupConnectionResilience = installMobileConnectionResilience(connection);

        // @ts-ignore
        APP.connection = connection;

        break;
    }

    case CONNECTION_DISCONNECTED:
    case CONNECTION_FAILED: {
        cleanupConnectionResilience?.();
        cleanupConnectionResilience = undefined;
        break;
    }
    }

    return next(action);
});
