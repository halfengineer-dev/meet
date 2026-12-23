import { NativeModules, Platform } from 'react-native';

import { IReduxState } from '../../app/types';
import { PIP_ENABLED } from '../../base/flags/constants';
import { getFeatureFlag } from '../../base/flags/functions';

/**
 * Checks whether Picture-in-Picture is enabled.
 *
 * @param {Object} state - The Redux state.
 * @returns {boolean} Whether PiP is enabled or not.
 */
export function isPipEnabled(state: IReduxState) {
    let enabled = getFeatureFlag(state, PIP_ENABLED);

    // Override flag for Android, since it might be unsupported.
    if (Platform.OS === 'android' && (typeof enabled === 'undefined' || enabled)) {
        enabled = Boolean(NativeModules.PictureInPicture?.SUPPORTED);
    }

    return Boolean(enabled);
}

/**
 * Enabled/Disables the PictureInPicture mode in PiP native module.
 *
 * @param {boolean} enabled - Whether the PiP mode should be enabled.
 * @returns {void}
 */
export function setPictureInPictureEnabled(enabled: boolean) {
    const { PictureInPicture } = NativeModules;

    if (PictureInPicture?.setPictureInPictureEnabled) {
        PictureInPicture.setPictureInPictureEnabled(enabled);
    }
}

/**
 * Syncs whether automatic PiP on background/Home is enabled.
 *
 * @param {boolean} autoEnabled - Whether automatic PiP is enabled by user preference.
 * @returns {void}
 */
export function setAutoPipEnabled(autoEnabled: boolean) {
    const { PictureInPicture } = NativeModules;

    if (PictureInPicture?.setAutoEnterEnabled) {
        PictureInPicture.setAutoEnterEnabled(autoEnabled);
    }
}

/**
 * Updates the native Android PiP aspect ratio to match the active stage video track.
 *
 * @param {number} [width] - Video width in pixels.
 * @param {number} [height] - Video height in pixels.
 * @returns {void}
 */
export function setPictureInPictureAspectRatio(width?: number, height?: number) {
    if (Platform.OS !== 'android') {
        return;
    }

    const { PictureInPicture } = NativeModules;

    if (PictureInPicture?.setAspectRatio) {
        PictureInPicture.setAspectRatio(width || 0, height || 0);
    }
}
