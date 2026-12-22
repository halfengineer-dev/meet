import { IReduxState } from '../../app/types';

/**
 * Picture-in-Picture mobile helper is a no-op on Web.
 *
 * @param {IReduxState} _state - The Redux state.
 * @returns {boolean}
 */
export function isPipEnabled(_state: IReduxState): boolean {
    return false;
}

/**
 * No-op on Web.
 *
 * @param {boolean} _enabled - Unused.
 * @returns {void}
 */
export function setPictureInPictureEnabled(_enabled: boolean): void {
    // No-op on Web.
}

/**
 * No-op on Web.
 *
 * @param {boolean} _autoEnabled - Unused.
 * @returns {void}
 */
export function setAutoPipEnabled(_autoEnabled: boolean): void {
    // No-op on Web.
}
