import { IReduxState } from '../app/types';

export const HOST_TOOLS_WIDTH = 340;

/**
 * Returns whether the Host tools side panel is currently open.
 *
 * @param {IReduxState} state - Global Redux state.
 * @returns {boolean}
 */
export function getHostToolsOpen(state: IReduxState): boolean {
    return Boolean(state['features/host-tools']?.isOpen);
}

/**
 * Returns the width reserved by the Host tools side panel when open.
 *
 * @param {IReduxState} state - Global Redux state.
 * @returns {number}
 */
export function getHostToolsWidth(state: IReduxState): number {
    return getHostToolsOpen(state) ? HOST_TOOLS_WIDTH : 0;
}
