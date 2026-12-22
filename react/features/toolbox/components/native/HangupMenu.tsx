import React, { useCallback } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import { createBreakoutRoomsEvent, createToolbarEvent } from '../../../analytics/AnalyticsEvents';
import { sendAnalytics } from '../../../analytics/functions';
import { appNavigate } from '../../../app/actions';
import { IReduxState } from '../../../app/types';
import { endConference } from '../../../base/conference/actions';
import { hideSheet } from '../../../base/dialog/actions';
import { PARTICIPANT_ROLE } from '../../../base/participants/constants';
import { getLocalParticipant } from '../../../base/participants/functions';
import { moveToRoom } from '../../../breakout-rooms/actions';
import { isInBreakoutRoom } from '../../../breakout-rooms/functions';

/**
 * Full-screen dimmed End/Leave/Cancel action sheet matching the Faceonn call UI.
 *
 * @returns {JSX.Element} - The hangup menu.
 */
function HangupMenu() {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const inBreakoutRoom = useSelector(isInBreakoutRoom);
    const { conference } = useSelector((state: IReduxState) => state['features/base/conference']);
    const endConferenceSupported = Boolean(conference?.isEndConferenceSupported());
    const isModerator = useSelector((state: IReduxState) =>
        getLocalParticipant(state)?.role === PARTICIPANT_ROLE.MODERATOR);
    const canEndForAll = isModerator || endConferenceSupported;

    const handleCancel = useCallback(() => {
        dispatch(hideSheet());
    }, [ dispatch ]);

    const handleEndConference = useCallback(() => {
        dispatch(hideSheet());
        sendAnalytics(createToolbarEvent('endmeeting'));
        dispatch(endConference());
    }, [ dispatch ]);

    const handleLeaveConference = useCallback(() => {
        dispatch(hideSheet());
        sendAnalytics(createToolbarEvent('hangup'));
        dispatch(appNavigate(undefined));
    }, [ dispatch ]);

    const handleLeaveBreakoutRoom = useCallback(() => {
        dispatch(hideSheet());
        sendAnalytics(createBreakoutRoomsEvent('leave'));
        dispatch(moveToRoom());
    }, [ dispatch ]);

    return (
        <View style = { styles.backdrop }>
            <Pressable
                accessibilityLabel = 'Dismiss hangup menu'
                onPress = { handleCancel }
                style = { styles.scrimTap } />

            <View
                style = { [
                    styles.actionsStack,
                    {
                        paddingBottom: Math.max(insets.bottom, 16) + 8,
                        paddingLeft: Math.max(insets.left, 16),
                        paddingRight: Math.max(insets.right, 16),
                    }
                ] }>
                { canEndForAll && (
                    <TouchableOpacity
                        accessibilityLabel = 'End meeting for all'
                        accessibilityRole = 'button'
                        activeOpacity = { 0.85 }
                        onPress = { handleEndConference }
                        style = { [ styles.actionBtn, styles.endForAllBtn ] }>
                        <Text style = { styles.endForAllText }>End meeting for all</Text>
                    </TouchableOpacity>
                ) }

                <TouchableOpacity
                    accessibilityLabel = 'Leave meeting'
                    accessibilityRole = 'button'
                    activeOpacity = { 0.82 }
                    onPress = { handleLeaveConference }
                    style = { [ styles.actionBtn, styles.secondaryGlassBtn ] }>
                    <Text style = { styles.leaveText }>Leave meeting</Text>
                </TouchableOpacity>

                { inBreakoutRoom && (
                    <TouchableOpacity
                        accessibilityLabel = 'Leave breakout room'
                        accessibilityRole = 'button'
                        activeOpacity = { 0.82 }
                        onPress = { handleLeaveBreakoutRoom }
                        style = { [ styles.actionBtn, styles.secondaryGlassBtn ] }>
                        <Text style = { styles.leaveText }>Leave breakout room</Text>
                    </TouchableOpacity>
                ) }

                <TouchableOpacity
                    accessibilityLabel = 'Cancel'
                    accessibilityRole = 'button'
                    activeOpacity = { 0.82 }
                    onPress = { handleCancel }
                    style = { [ styles.actionBtn, styles.secondaryGlassBtn ] }>
                    <Text style = { styles.cancelText }>Cancel</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

export default HangupMenu;

const styles = StyleSheet.create({
    backdrop: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(18, 18, 22, 0.78)',
        justifyContent: 'flex-end',
        zIndex: 100
    },
    scrimTap: {
        flex: 1
    },
    actionsStack: {
        width: '100%',
        maxWidth: 500,
        alignSelf: 'center',
        gap: 10
    },
    actionBtn: {
        height: 54,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center'
    },
    endForAllBtn: {
        backgroundColor: '#E11D48'
    },
    secondaryGlassBtn: {
        backgroundColor: 'rgba(62, 62, 68, 0.88)',
        borderWidth: 0.5,
        borderColor: 'rgba(255, 255, 255, 0.1)'
    },
    endForAllText: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '600'
    },
    leaveText: {
        color: '#FB7185',
        fontSize: 17,
        fontWeight: '500'
    },
    cancelText: {
        color: '#38BDF8',
        fontSize: 17,
        fontWeight: '600'
    }
});
