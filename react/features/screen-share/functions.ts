import { IReduxState } from '../app/types';
import { isWindows } from '../base/environment/environment';
import { isMobileBrowser } from '../base/environment/utils';
import JitsiMeetJS, { browser } from '../base/lib-jitsi-meet';
import { getLocalDesktopTrack } from '../base/tracks/functions';

/**
 * Is the current screen sharing session audio only.
 *
 * @param {IReduxState} state - The state of the application.
 * @returns {boolean}
 */
export function isAudioOnlySharing(state: IReduxState) {
    return isScreenAudioShared(state) && !isScreenVideoShared(state);
}

/**
 * State of audio sharing.
 *
 * @param {IReduxState} state - The state of the application.
 * @returns {boolean}
 */
export function isScreenAudioShared(state: IReduxState) {
    return state['features/screen-share'].isSharingAudio;
}

/**
 * Returns the visibility of the audio only screen share button. Currently only chrome browser and electron on
 * windows supports this functionality.
 *
 * @returns {boolean}
 */
export function isScreenAudioSupported() {
    return (!isMobileBrowser() && browser.isChromiumBased()) || (browser.isElectron() && isWindows());
}

/**
 * Is any screen media currently being shared, audio or video.
 *
 * @param {IReduxState} state - The state of the application.
 * @returns {boolean}
 */
export function isScreenMediaShared(state: IReduxState) {
    return isScreenAudioShared(state) || isScreenVideoShared(state);
}

/**
 * Is screen sharing currently active.
 *
 * @param {IReduxState} state - The state of the application.
 * @returns {boolean}
 */
export function isScreenVideoShared(state: IReduxState) {
    const tracks = state['features/base/tracks'];
    const localScreenshare = getLocalDesktopTrack(tracks);

    return localScreenshare?.jitsiTrack && !localScreenshare.jitsiTrack.isMuted();
}

export interface IBrowserScreenShareCapability {
    canCapture: boolean;
    explanationDescription: string;
    explanationTitle: string;
    mode: 'full_desktop' | 'mobile_browser_restricted' | 'unsupported';
}

/**
 * Inspects real runtime screen-capture capabilities for web and mobile browsers.
 * Never claims whole-device screen capture on mobile browsers that do not expose it.
 *
 * @returns {IBrowserScreenShareCapability}
 */
export function getBrowserScreenShareCapability(): IBrowserScreenShareCapability {
    const mobile = isMobileBrowser();
    const mediaDevices = typeof navigator !== 'undefined' ? (navigator as any).mediaDevices : undefined;
    const hasGetDisplayMedia = typeof mediaDevices?.getDisplayMedia === 'function';
    const desktopEnabled = typeof JitsiMeetJS?.isDesktopSharingEnabled === 'function'
        ? JitsiMeetJS.isDesktopSharingEnabled()
        : hasGetDisplayMedia;

    if (!mobile && desktopEnabled) {
        return {
            canCapture: true,
            mode: 'full_desktop',
            explanationTitle: '',
            explanationDescription: ''
        };
    }

    if (mobile && hasGetDisplayMedia && desktopEnabled) {
        return {
            canCapture: true,
            mode: 'mobile_browser_restricted',
            explanationTitle: 'Mobile browser screen sharing',
            explanationDescription:
                'Browser screen sharing is limited to what your mobile browser and OS permit. '
                + 'Use the Faceonn mobile app to share your entire device screen across apps.'
        };
    }

    if (browser?.isIosBrowser?.()) {
        return {
            canCapture: false,
            mode: 'unsupported',
            explanationTitle: 'Screen sharing unavailable in iOS browser',
            explanationDescription:
                'iOS Safari and iOS browsers do not allow web pages to capture the device screen. '
                + 'Open this meeting in the Faceonn iOS app to share your entire screen.'
        };
    }

    return {
        canCapture: false,
        mode: 'unsupported',
        explanationTitle: 'Screen sharing unavailable in this mobile browser',
        explanationDescription:
            'This mobile browser does not expose screen capture (getDisplayMedia). '
            + 'Open this meeting in the Faceonn mobile app to share your entire screen.'
    };
}
