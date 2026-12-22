import { IReduxState, IStore } from '../../app/types';
import { getAppProp } from '../../base/app/functions';
import { showNotification } from '../../notifications/actions';
import { NOTIFICATION_TIMEOUT_TYPE } from '../../notifications/constants';
import JitsiMeetJS from '../lib-jitsi-meet';
import { setScreenshareMuted } from '../media/actions';

import { addLocalTrack, replaceLocalTrack } from './actions.any';
import { getLocalDesktopTrack, getTrackState } from './functions.native';
import logger from './logger';


export * from './actions.any';

/**
 * Emits non-fatal screen sharing lifecycle updates back to the React Native SDK host app
 * without ever terminating or interrupting the active conference.
 */
function _emitScreenShareState(
        state: IReduxState,
        lifecycle: 'idle' | 'permission_requested' | 'starting' | 'active' | 'stopping' | 'failed',
        error: string | null = null) {
    const handlers = getAppProp({ getState: () => state } as any, 'rnSdkHandlers');

    handlers?.onScreenShareStateChanged?.({ state: lifecycle, error });
}

/**
 * Maps native MediaProjection / ReplayKit errors into clear user-facing messages.
 */
function _formatScreenShareError(error: any): string {
    const raw = String(error?.message || error || '').toLowerCase();

    if (raw.includes('notallowed') || raw.includes('permission') || raw.includes('denied') || raw.includes('cancel')) {
        return 'Screen sharing permission was denied or cancelled. You remain in the meeting.';
    }
    if (raw.includes('foreground') || raw.includes('service')) {
        return 'Screen-sharing service could not start. Please retry or check notification permission.';
    }

    return 'Screen capture is unavailable right now. You remain in the meeting.';
}

/**
 * Signals that the local participant is ending screensharing or beginning the screensharing flow.
 *
 * @param {boolean} enabled - The state to toggle screen sharing to.
 * @param {boolean} _ignore1 - Ignored.
 * @param {any} _ignore2 - Ignored.
 * @returns {Function}
 */
export function toggleScreensharing(enabled: boolean, _ignore1?: boolean, _ignore2?: any) {
    return (dispatch: IStore['dispatch'], getState: IStore['getState']) => {
        if (enabled) {
            _startScreenSharing(dispatch, getState);
        } else {
            _emitScreenShareState(getState(), 'stopping');
            dispatch(setScreenshareMuted(true));
            _emitScreenShareState(getState(), 'idle');
        }
    };
}

/**
 * Creates desktop track and replaces the local one using fresh state after async OS prompts.
 *
 * @private
 * @param {Dispatch} dispatch - The redux {@code dispatch} function.
 * @param {Function} getState - The redux {@code getState} function.
 * @returns {Promise<void>}
 */
async function _startScreenSharing(dispatch: IStore['dispatch'], getState: IStore['getState']) {
    const initialState = getState();

    _emitScreenShareState(initialState, 'permission_requested');

    try {
        const tracks: any[] = await JitsiMeetJS.createLocalTracks({ devices: [ 'desktop' ] });
        const track = tracks?.[0];

        if (!track) {
            throw new Error('No screen capture track returned');
        }

        // Re-read fresh state after awaiting MediaProjection / ReplayKit prompt so
        // track replacement and audio-only checks never use stale snapshots.
        const latestState = getState();

        _emitScreenShareState(latestState, 'starting');

        const currentLocalDesktopTrack = getLocalDesktopTrack(getTrackState(latestState));
        const currentJitsiTrack = currentLocalDesktopTrack?.jitsiTrack;

        if (currentJitsiTrack) {
            await dispatch(replaceLocalTrack(currentJitsiTrack, track));
        } else {
            await dispatch(addLocalTrack(track));
        }

        _emitScreenShareState(getState(), 'active');

        const { enabled: audioOnly } = getState()['features/base/low-bandwidth-mode'];

        if (audioOnly) {
            dispatch(showNotification({
                titleKey: 'notify.screenSharingAudioOnlyTitle',
                descriptionKey: 'notify.screenSharingAudioOnlyDescription',
                maxLines: 3
            }, NOTIFICATION_TIMEOUT_TYPE.LONG));
        }
    } catch (error: any) {
        const message = _formatScreenShareError(error);

        logger.warn('Screen sharing failed safely without terminating conference', error);
        _emitScreenShareState(getState(), 'failed', message);
        dispatch(showNotification({
            titleKey: 'notify.screenSharingFailedTitle',
            description: message,
            maxLines: 3
        }, NOTIFICATION_TIMEOUT_TYPE.MEDIUM));
    }
}
