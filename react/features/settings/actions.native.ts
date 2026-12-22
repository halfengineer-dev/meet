import { Linking } from 'react-native';

import { IStore } from '../app/types';
import { isTokenAuthEnabled } from '../authentication/functions';
import { hangup } from '../base/connection/actions.native';
import { openDialog } from '../base/dialog/actions';
import { navigate } from '../mobile/navigation/components/conference/ConferenceNavigationContainerRef';
import { screen } from '../mobile/navigation/routes';

import LogoutDialog from './components/native/LogoutDialog';


/**
 * Navigates to the native settings screen so the user can manage self-view preferences.
 *
 * @returns {Function}
 */
export function openSelfViewSettings() {
    return () => {
        navigate(screen.settings.main);
    };
}


/**
 * Opens {@code LogoutDialog}.
 *
 * @returns {Function}
 */
export function openLogoutDialog() {
    return (dispatch: IStore['dispatch'], getState: IStore['getState']) => {
        const state = getState();
        const { conference } = state['features/base/conference'];

        const logoutUrl = state['features/base/config'].tokenLogoutUrl;

        dispatch(openDialog('LogoutDialog', LogoutDialog, {
            onLogout() {
                if (isTokenAuthEnabled(state)) {
                    if (logoutUrl) {
                        Linking.openURL(logoutUrl);
                    }

                    dispatch(hangup(true));
                } else {
                    conference?.room.xmpp.moderator.logout(() => dispatch(hangup(true)));
                }
            }
        }));
    };
}
