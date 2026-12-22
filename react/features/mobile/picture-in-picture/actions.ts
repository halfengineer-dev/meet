import { NativeModules } from 'react-native';

import { IStore } from '../../app/types';
import { getAppProp } from '../../base/app/functions';
import { triggerManualIosPip } from '../../base/media/components/native/Video';
import Platform from '../../base/react/Platform.native';

import { ENTER_PICTURE_IN_PICTURE } from './actionTypes';
import { isPipEnabled } from './functions';
import logger from './logger';

/**
 * Enters (or rather initiates entering) picture-in-picture without ever risking
 * conference termination if PiP is unavailable or restricted by the OS.
 *
 * @public
 * @returns {Function}
 */
export function enterPictureInPicture() {
    return (dispatch: IStore['dispatch'], getState: IStore['getState']) => {
        const state = getState();
        const handlers = getAppProp({ getState: () => state } as any, 'rnSdkHandlers');

        if (!isPipEnabled(state)) {
            handlers?.onPipStateChanged?.({ state: 'disabled', error: null });

            return;
        }

        const { PictureInPicture } = NativeModules;

        handlers?.onPipStateChanged?.({ state: 'entering', error: null });

        if (Platform.OS === 'android') {
            if (!PictureInPicture?.enterPictureInPicture) {
                handlers?.onPipStateChanged?.({
                    state: 'unsupported',
                    error: 'Picture-in-Picture is not supported on this device'
                });

                return;
            }

            Promise.resolve(PictureInPicture.enterPictureInPicture())
                .then((entered: any) => {
                    if (entered === false) {
                        handlers?.onPipStateChanged?.({
                            state: 'available',
                            error: 'Picture-in-Picture unavailable right now'
                        });
                    }
                    dispatch({ type: ENTER_PICTURE_IN_PICTURE });
                })
                .catch((e: any) => {
                    logger.warn(`Error entering PiP mode: ${e?.message || e}`);
                    handlers?.onPipStateChanged?.({
                        state: 'available',
                        error: e?.message || 'Picture-in-Picture could not be started'
                    });
                });

            return;
        }

        if (Platform.OS === 'ios') {
            const started = triggerManualIosPip();

            if (!started) {
                handlers?.onPipStateChanged?.({
                    state: 'available',
                    error: 'PiP activates on iOS when another participant’s video is visible.'
                });
            }
        }

        dispatch({ type: ENTER_PICTURE_IN_PICTURE });
    };
}
