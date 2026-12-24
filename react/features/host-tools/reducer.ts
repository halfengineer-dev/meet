import ReducerRegistry from '../base/redux/ReducerRegistry';

import {
    CLOSE_HOST_TOOLS,
    OPEN_HOST_TOOLS,
    SET_HOST_MEETING_NOTES,
    SET_HOST_PERMISSION,
    SET_HOST_TOOLS_SUBVIEW
} from './actionTypes';
import { HostToolsSubview, IHostPermissions } from './actions';

export interface IHostToolsState {
    isOpen: boolean;
    notes: string;
    permissions: IHostPermissions;
    subview: HostToolsSubview;
}

const DEFAULT_PERMISSIONS: IHostPermissions = {
    allowChat: true,
    allowLanguageChange: true,
    allowRename: true,
    allowWhiteboard: true,
    screenShareMaxCount: 'one',
    screenShareOverride: 'host',
    whiteboardInitiate: 'all',
    whiteboardOverride: 'host'
};

const DEFAULT_STATE: IHostToolsState = {
    isOpen: false,
    notes: '',
    permissions: DEFAULT_PERMISSIONS,
    subview: 'main'
};

ReducerRegistry.register<IHostToolsState>('features/host-tools', (state = DEFAULT_STATE, action): IHostToolsState => {
    switch (action.type) {
    case OPEN_HOST_TOOLS:
        return {
            ...state,
            isOpen: true,
            subview: action.subview ?? state.subview ?? 'main'
        };
    case CLOSE_HOST_TOOLS:
        return {
            ...state,
            isOpen: false,
            subview: 'main'
        };
    case SET_HOST_TOOLS_SUBVIEW:
        return {
            ...state,
            subview: action.subview
        };
    case SET_HOST_PERMISSION:
        return {
            ...state,
            permissions: {
                ...state.permissions,
                ...action.permissions
            }
        };
    case SET_HOST_MEETING_NOTES:
        return {
            ...state,
            notes: action.notes
        };
    default:
        return state;
    }
});
