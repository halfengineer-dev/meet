import {
    CLOSE_HOST_TOOLS,
    OPEN_HOST_TOOLS,
    SET_HOST_MEETING_NOTES,
    SET_HOST_PERMISSION,
    SET_HOST_TOOLS_SUBVIEW
} from './actionTypes';

export type HostToolsSubview = 'main' | 'share' | 'advanced' | 'captions' | 'notes';

export interface IHostPermissions {
    allowChat: boolean;
    allowLanguageChange: boolean;
    allowRename: boolean;
    allowWhiteboard: boolean;
    screenShareMaxCount: 'one' | 'multiple';
    screenShareOverride: 'host' | 'all';
    whiteboardInitiate: 'host' | 'all';
    whiteboardOverride: 'host' | 'all';
}

/**
 * Opens the Host tools docked side panel.
 *
 * @param {HostToolsSubview} subview - Optional initial subview to show.
 * @returns {Object}
 */
export function openHostTools(subview?: HostToolsSubview) {
    return {
        type: OPEN_HOST_TOOLS,
        subview
    };
}

/**
 * Closes the Host tools docked side panel.
 *
 * @returns {Object}
 */
export function closeHostTools() {
    return {
        type: CLOSE_HOST_TOOLS
    };
}

/**
 * Sets the active sub-view inside the Host tools panel.
 *
 * @param {HostToolsSubview} subview - Target subview.
 * @returns {Object}
 */
export function setHostToolsSubview(subview: HostToolsSubview) {
    return {
        type: SET_HOST_TOOLS_SUBVIEW,
        subview
    };
}

/**
 * Updates one or more host permission settings.
 *
 * @param {Partial<IHostPermissions>} permissions - Partial permission updates.
 * @returns {Object}
 */
export function setHostPermissions(permissions: Partial<IHostPermissions>) {
    return {
        type: SET_HOST_PERMISSION,
        permissions
    };
}

/**
 * Updates local meeting notes inside Host tools.
 *
 * @param {string} notes - Meeting notes text.
 * @returns {Object}
 */
export function setHostMeetingNotes(notes: string) {
    return {
        type: SET_HOST_MEETING_NOTES,
        notes
    };
}
