import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { connect, useDispatch } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { getConferenceName } from '../../../base/conference/functions';
import { openSheet } from '../../../base/dialog/actions';
import {
    AUDIO_DEVICE_BUTTON_ENABLED,
    TOGGLE_CAMERA_BUTTON_ENABLED
} from '../../../base/flags/constants';
import { getFeatureFlag } from '../../../base/flags/functions';
import Icon from '../../../base/icons/components/Icon';
import { IconArrowDown } from '../../../base/icons/svg';
import AudioDeviceToggleButton from '../../../mobile/audio-mode/components/AudioDeviceToggleButton';
import PictureInPictureButton from '../../../mobile/picture-in-picture/components/PictureInPictureButton';
import { isRoomNameEnabled } from '../../../prejoin/functions.native';
import RaiseHandContainerButtons from '../../../reactions/components/native/RaiseHandContainerButtons';
import ToggleCameraButton from '../../../toolbox/components/native/ToggleCameraButton';
import { isToolboxVisible } from '../../../toolbox/functions.native';
import TileViewButton from '../../../video-layout/components/TileViewButton';

import Labels from './Labels';
import MeetingInfoSheet from './MeetingInfoSheet';
import styles from './styles';


interface IProps {

    /**
     * Whether the audio device button should be displayed.
     */
    _audioDeviceButtonEnabled: boolean;

    /**
     * Creates a function to be invoked when the onPress of the touchables are
     * triggered.
     */
    _createOnPress: Function;

    /**
     * Whether participants feature is enabled or not.
     */
    _isParticipantsPaneEnabled: boolean;

    /**
     * Name of the meeting we're currently in.
     */
    _meetingName: string;

    /**
     * Whether displaying the current room name is enabled or not.
     */
    _roomNameEnabled: boolean;

    /**
     * Whether the toggle camera button should be displayed.
     */
    _toggleCameraButtonEnabled: boolean;

    /**
     * Faceonn app theme colors injected via config.
     */
    _faceonnTheme?: {
        mode?: 'light' | 'dark';
        isAmoled?: boolean;
        primary?: string;
        barBg?: string;
        pillBg?: string;
        border?: string;
        textPrimary?: string;
        textSecondary?: string;
    };

    /**
     * True if the navigation bar should be visible.
     */
    _visible: boolean;
}

const ANIM_EASE = Easing.bezier(0.42, 0, 0.58, 1);

/**
 * Implements a full-width blur-light-black navigation bar rendered at the top of
 * the conference screen, auto-hiding smoothly after 5 seconds.
 *
 * @param {IProps} props - The React props passed to this component.
 * @returns {JSX.Element}
 */
const TitleBar = (props: IProps) => {
    const { _faceonnTheme, _visible } = props;
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const [ shouldRender, setShouldRender ] = useState(_visible);
    const anim = useRef(new Animated.Value(_visible ? 1 : 0)).current;

    useEffect(() => {
        if (_visible) {
            setShouldRender(true);
            Animated.timing(anim, {
                toValue: 1,
                duration: 240,
                easing: ANIM_EASE,
                useNativeDriver: true
            }).start();
        } else {
            Animated.timing(anim, {
                toValue: 0,
                duration: 220,
                easing: ANIM_EASE,
                useNativeDriver: true
            }).start(({ finished }) => {
                if (finished) {
                    setShouldRender(false);
                }
            });
        }
    }, [ _visible, anim ]);

    if (!shouldRender) {
        return null;
    }

    const barBg = _faceonnTheme?.barBg || 'rgba(18, 18, 22, 0.74)';
    const pillBg = _faceonnTheme?.pillBg || 'rgba(255, 255, 255, 0.14)';
    const borderColor = _faceonnTheme?.border || 'rgba(255, 255, 255, 0.1)';
    const iconColor = '#FFFFFF';

    const pillBtnStyles = {
        ...styles.titleBarButton,
        iconStyle: {
            ...styles.titleBarButton.iconStyle,
            color: iconColor
        }
    };
    const pillContainerStyle = [
        styles.titleBarButtonContainer,
        { backgroundColor: pillBg }
    ];

    const translateY = anim.interpolate({
        inputRange: [ 0, 1 ],
        outputRange: [ -18, 0 ]
    });

    return (
        <Animated.View
            pointerEvents = { _visible ? 'box-none' : 'none' }
            style = { [
                styles.titleBarSafeViewColor as ViewStyle,
                {
                    backgroundColor: barBg,
                    borderBottomColor: borderColor,
                    opacity: anim,
                    paddingTop: insets.top,
                    paddingLeft: insets.left,
                    paddingRight: insets.right,
                    transform: [ { translateY } ]
                }
            ] }>
            <View style = { styles.titleBarWrapper as ViewStyle }>
                <View style = { [ styles.pipButtonContainer as ViewStyle, { backgroundColor: pillBg } ] }>
                    <PictureInPictureButton
                        styles = { {
                            ...styles.pipButton,
                            iconStyle: {
                                ...styles.pipButton.iconStyle,
                                color: iconColor
                            }
                        } } />
                </View>
                <View
                    pointerEvents = 'box-none'
                    style = { styles.roomNameWrapper as ViewStyle }>
                    {
                        props._roomNameEnabled
                        && <TouchableOpacity
                            accessibilityLabel = 'Meeting info'
                            accessibilityRole = 'button'
                            activeOpacity = { 0.7 }
                            onPress = { () => dispatch(openSheet(MeetingInfoSheet)) }
                            style = { [ styles.roomNameView as ViewStyle, { flexDirection: 'row', alignItems: 'center' } ] }>
                            <Text
                                numberOfLines = { 1 }
                                style = { [ styles.roomName, { color: iconColor } ] }>
                                { props._meetingName }
                            </Text>
                            <Icon
                                src = { IconArrowDown }
                                style = { { color: iconColor, fontSize: 15, marginLeft: 4 } } />
                        </TouchableOpacity>
                    }
                    {/* eslint-disable-next-line react/jsx-no-bind */}
                    <Labels createOnPress = { props._createOnPress } />
                </View>
                <View style = { pillContainerStyle }>
                    <RaiseHandContainerButtons styles = { pillBtnStyles } />
                </View>
                <View style = { pillContainerStyle }>
                    <TileViewButton styles = { pillBtnStyles } />
                </View>
                {
                    props._audioDeviceButtonEnabled
                    && <View style = { pillContainerStyle }>
                        <AudioDeviceToggleButton styles = { pillBtnStyles } />
                    </View>
                }
                {
                    props._toggleCameraButtonEnabled
                    && <View style = { pillContainerStyle }>
                        <ToggleCameraButton styles = { pillBtnStyles } />
                    </View>
                }
            </View>
        </Animated.View>
    );
};

/**
 * Maps part of the Redux store to the props of this component.
 *
 * @param {Object} state - The Redux state.
 * @returns {IProps}
 */
function _mapStateToProps(state: IReduxState) {
    return {
        _audioDeviceButtonEnabled: getFeatureFlag(state, AUDIO_DEVICE_BUTTON_ENABLED, true),
        _faceonnTheme: state['features/base/config'].faceonnTheme,
        _meetingName: getConferenceName(state),
        _roomNameEnabled: isRoomNameEnabled(state),
        _toggleCameraButtonEnabled: getFeatureFlag(state, TOGGLE_CAMERA_BUTTON_ENABLED, true),
        _visible: isToolboxVisible(state)
    };
}

export default connect(_mapStateToProps)(TitleBar);
