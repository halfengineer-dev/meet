import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { connect, useSelector } from 'react-redux';

import { IReduxState, IStore } from '../../../app/types';
import ColorSchemeRegistry from '../../../base/color-scheme/ColorSchemeRegistry';
import { getParticipantCountWithFake } from '../../../base/participants/functions';
import { isLocalVideoTrackDesktop } from '../../../base/tracks/functions.native';
import { iAmVisitor } from '../../../visitors/functions';
import { customButtonPressed } from '../../actions.native';
import { getVisibleNativeButtons, isToolboxVisible } from '../../functions.native';
import { useNativeToolboxButtons } from '../../hooks.native';
import { IToolboxNativeButton } from '../../types';

import styles from './styles';

interface IProps {
    _iAmVisitor: boolean;
    _styles: any;
    _visible: boolean;
    dispatch: IStore['dispatch'];
}

const ANIM_EASE = Easing.bezier(0.42, 0, 0.58, 1);

/**
 * Icon-only conference bottom toolbar supporting light/dark Faceonn themes,
 * state indicators, participant count badge, and 5-second auto-hide animation.
 */
function Toolbox(props: IProps) {
    const {
        _iAmVisitor,
        _styles,
        _visible,
        dispatch
    } = props;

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

    const { clientWidth } = useSelector((state: IReduxState) => state['features/base/responsive-ui']);
    const { customToolbarButtons, faceonnTheme } = useSelector((state: IReduxState) => state['features/base/config']);
    const toolbarBackgroundColor = useSelector((state: IReduxState) => state['features/base/config'].toolbarConfig?.backgroundColor);
    const {
        mainToolbarButtonsThresholds,
        toolbarButtons
    } = useSelector((state: IReduxState) => state['features/toolbox']);

    const participantCount = useSelector(getParticipantCountWithFake);
    const isSharingScreen = useSelector(isLocalVideoTrackDesktop);
    const audioMuted = useSelector((state: IReduxState) => Boolean(state['features/base/media'].audio.muted));
    const audioError = useSelector((state: IReduxState) => Boolean(state['features/base/media'].audio.unmuteBlocked));
    const videoMuted = useSelector((state: IReduxState) => Boolean(state['features/base/media'].video.muted));
    const captionsActive = useSelector((state: IReduxState) => Boolean(state['features/subtitles']?._requestingSubtitles));

    const allButtons = useNativeToolboxButtons(customToolbarButtons);

    if (!shouldRender) {
        return null;
    }

    const { mainMenuButtons } = getVisibleNativeButtons({
        allButtons,
        clientWidth,
        iAmVisitor: _iAmVisitor,
        mainToolbarButtonsThresholds,
        toolbarButtons
    });

    const { buttonStylesBorderless, hangupButtonStyles } = _styles;
    const isLight = faceonnTheme?.mode === 'light';

    const barBg = (toolbarBackgroundColor as string | undefined)
        || faceonnTheme?.barBg
        || (isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(18, 18, 22, 0.78)');
    const borderColor = faceonnTheme?.border
        || (isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.12)');
    const iconColor = isLight ? '#0F172A' : '#FFFFFF';
    const pillBg = faceonnTheme?.pillBg
        || (isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.11)');
    const activeBlue = faceonnTheme?.primary || '#2563EB';
    const hangupColor = faceonnTheme?.danger || '#E11D48';

    const baseCircleStyle: ViewStyle = {
        alignItems: 'center',
        backgroundColor: pillBg,
        borderRadius: 22,
        height: 44,
        justifyContent: 'center',
        width: 44
    };

    const getButtonStyles = (key: string) => {
        if (key === 'hangup') {
            const endStyle = {
                ...hangupButtonStyles,
                iconStyle: {
                    ...hangupButtonStyles?.iconStyle,
                    color: '#FFFFFF',
                    fontSize: 22
                },
                style: {
                    ...baseCircleStyle,
                    backgroundColor: hangupColor
                },
                underlayColor: '#BE123C'
            };

            return { normal: endStyle, toggled: endStyle };
        }

        const isMutedDanger = (key === 'microphone' && audioMuted) || (key === 'camera' && videoMuted);
        const isActiveHighlight = (key === 'desktop' && isSharingScreen)
            || (key === 'closedcaptions' && captionsActive);

        const normalBg = isActiveHighlight ? activeBlue : pillBg;
        const normalIcon = isActiveHighlight ? '#FFFFFF' : iconColor;

        const normal = {
            ...buttonStylesBorderless,
            iconStyle: {
                ...buttonStylesBorderless?.iconStyle,
                color: normalIcon,
                fontSize: 22
            },
            style: {
                ...baseCircleStyle,
                backgroundColor: normalBg
            },
            underlayColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.2)'
        };

        const toggled = {
            ...normal,
            iconStyle: {
                ...normal.iconStyle,
                color: isMutedDanger ? '#EF4444' : '#FFFFFF'
            },
            style: {
                ...baseCircleStyle,
                backgroundColor: isMutedDanger
                    ? 'rgba(239, 68, 68, 0.2)'
                    : activeBlue
            }
        };

        return { normal, toggled };
    };

    const barStyle: ViewStyle = {
        ...styles.toolbox as ViewStyle,
        backgroundColor: 'transparent',
        alignSelf: 'center',
        maxWidth: 520,
        width: '100%',
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: Math.max(insets.bottom, 10),
        paddingLeft: Math.max(insets.left, 12),
        paddingRight: Math.max(insets.right, 12),
        justifyContent: _iAmVisitor ? 'center' : 'space-evenly'
    };

    const translateY = anim.interpolate({
        inputRange: [ 0, 1 ],
        outputRange: [ 22, 0 ]
    });

    const renderBadgeForButton = (key: string) => {
        if (key === 'microphone' && audioError) {
            return (
                <View pointerEvents = 'none' style = { badgeStyles.errorDot }>
                    <Text style = { badgeStyles.errorText }>!</Text>
                </View>
            );
        }
        if ((key === 'overflowmenu' || key === 'participants-pane') && participantCount > 1) {
            return (
                <View
                    pointerEvents = 'none'
                    style = { [ badgeStyles.countPill, { backgroundColor: activeBlue } ] }>
                    <Text style = { badgeStyles.countText }>{ participantCount }</Text>
                </View>
            );
        }

        return null;
    };

    return (
        <Animated.View
            accessibilityRole = 'toolbar'
            pointerEvents = { _visible ? 'box-none' : 'none' }
            style = { [
                styles.toolboxContainer as ViewStyle,
                {
                    backgroundColor: barBg,
                    borderTopColor: borderColor,
                    opacity: anim,
                    transform: [ { translateY } ]
                }
            ] }>
            <View pointerEvents = 'box-none' style = { barStyle }>
                {
                    mainMenuButtons?.map(({ Content, key, text, ...rest }: IToolboxNativeButton) => {
                        const { normal, toggled } = getButtonStyles(key);

                        return (
                            <View key = { key } style = { badgeStyles.slotWrap }>
                                <Content
                                    { ...rest }
                                    /* eslint-disable react/jsx-no-bind */
                                    handleClick = { () => dispatch(customButtonPressed(key, text)) }
                                    isToolboxButton = { true }
                                    showLabel = { false }
                                    styles = { normal }
                                    toggledStyles = { toggled } />
                                { renderBadgeForButton(key) }
                            </View>
                        );
                    })
                }
            </View>
        </Animated.View>
    );
}

const badgeStyles = {
    slotWrap: {
        position: 'relative' as const,
        alignItems: 'center' as const,
        justifyContent: 'center' as const
    },
    countPill: {
        position: 'absolute' as const,
        top: -3,
        right: -5,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
        paddingHorizontal: 4,
        borderWidth: 1.5,
        borderColor: 'rgba(18, 18, 22, 0.85)'
    },
    countText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '700' as const
    },
    errorDot: {
        position: 'absolute' as const,
        top: -2,
        right: -2,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: '#EF4444',
        alignItems: 'center' as const,
        justifyContent: 'center' as const
    },
    errorText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '800' as const
    }
};

function _mapStateToProps(state: IReduxState) {
    return {
        _iAmVisitor: iAmVisitor(state),
        _styles: ColorSchemeRegistry.get(state, 'Toolbox'),
        _visible: isToolboxVisible(state)
    };
}

export default connect(_mapStateToProps)(Toolbox);
