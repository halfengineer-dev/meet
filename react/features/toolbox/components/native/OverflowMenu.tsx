import React, { useRef, useState } from 'react';
import {
    findNodeHandle,
    NativeModules,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    ViewStyle,
} from 'react-native';
import { ScreenCapturePickerView } from 'react-native-webrtc';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { hideSheet } from '../../../base/dialog/actions';
import BottomSheet from '../../../base/dialog/components/native/BottomSheet';
import Icon from '../../../base/icons/components/Icon';
import {
    IconCloseLarge,
    IconDotsHorizontal,
    IconGear,
    IconInfoCircle,
    IconScreenshare,
    IconSecurityOn,
    IconSubtitles,
    IconTileView,
    IconUsers,
} from '../../../base/icons/svg';
import { raiseHand } from '../../../base/participants/actions';
import {
    getLocalParticipant,
    getParticipantCountWithFake,
    hasRaisedHand,
} from '../../../base/participants/functions';
import { toggleScreensharing } from '../../../base/tracks/actions.native';
import { isLocalVideoTrackDesktop } from '../../../base/tracks/functions.native';
import { MeetingInfoSheetContent } from '../../../conference/components/native/MeetingInfoSheet';
import { isGifEnabled } from '../../../gifs/functions.native';
import { navigate } from '../../../mobile/navigation/components/conference/ConferenceNavigationContainerRef';
import { screen } from '../../../mobile/navigation/routes';
import { addReactionToBuffer, flushReactionBuffer } from '../../../reactions/actions.any';
import { toggleRequestingSubtitles } from '../../../subtitles/actions.any';
import { toggleTileView } from '../../../video-layout/actions.any';

type SheetView = 'more' | 'reactions' | 'info';

const STATUS_REACTIONS = [
    { id: 'yes', emoji: '✅', key: 'like' },
    { id: 'no', emoji: '❌', key: 'boo' },
    { id: 'slower', emoji: '⏪', key: 'silence' },
    { id: 'faster', emoji: '⏩', key: 'surprised' },
    { id: 'away', emoji: '☕', key: 'silence' },
];

const QUICK_REACTIONS = [
    { id: 'party', emoji: '🎉', key: 'clap' },
    { id: 'thumbsup', emoji: '👍', key: 'like' },
    { id: 'heart', emoji: '❤️', key: 'love' },
];

const ALL_REACTIONS = [
    { id: 'clap', emoji: '👏', key: 'clap' },
    { id: 'like', emoji: '👍', key: 'like' },
    { id: 'love', emoji: '❤️', key: 'love' },
    { id: 'laugh', emoji: '😂', key: 'laugh' },
    { id: 'surprised', emoji: '😮', key: 'surprised' },
    { id: 'party', emoji: '🎉', key: 'clap' },
];

const EFFECT_REACTIONS = [
    { id: 'balloon', emoji: '🎈', key: 'love' },
    { id: 'rocket', emoji: '🚀', key: 'surprised' },
    { id: 'like', emoji: '👍', key: 'like' },
    { id: 'laugh', emoji: '😂', key: 'laugh' },
    { id: 'party', emoji: '🎉', key: 'clap' },
    { id: 'love', emoji: '❤️', key: 'love' },
];

function OverflowMenu() {
    const dispatch = useDispatch();
    const [ viewMode, setViewMode ] = useState<SheetView>('more');
    const screenCapturePickerRef = useRef<any>(null);

    const localParticipant = useSelector(getLocalParticipant);
    const raisedHand = hasRaisedHand(localParticipant);
    const participantCount = useSelector(getParticipantCountWithFake);
    const isSharingScreen = useSelector(isLocalVideoTrackDesktop);
    const captionsEnabled = useSelector((state: IReduxState) => Boolean(state['features/subtitles']?._requestingSubtitles));
    const tileViewEnabled = useSelector((state: IReduxState) => Boolean(state['features/video-layout']?.tileViewEnabled));
    const gifEnabled = useSelector(isGifEnabled);

    const closeSheet = () => dispatch(hideSheet());

    const triggerReaction = (reactionKey: string) => {
        dispatch(addReactionToBuffer(reactionKey));
        dispatch(flushReactionBuffer());
        closeSheet();
    };

    const handleToggleRaiseHand = () => {
        dispatch(raiseHand(!raisedHand));
        closeSheet();
    };

    const handleToggleScreenShare = () => {
        if (Platform.OS === 'ios' && !isSharingScreen) {
            const handle = findNodeHandle(screenCapturePickerRef.current);

            if (handle && NativeModules.ScreenCapturePickerViewManager?.show) {
                NativeModules.ScreenCapturePickerViewManager.show(handle);
            } else {
                dispatch(toggleScreensharing(true));
            }
            closeSheet();
            return;
        }
        closeSheet();
        dispatch(toggleScreensharing(!isSharingScreen));
    };

    const renderMoreView = () => (
        <View style = { sheetStyles.container }>
            <View style = { sheetStyles.grabber } />

            {/* Top Row: Raise Hand + Quick Reactions + More Reactions (...) */}
            <View style = { sheetStyles.topReactionsRow }>
                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.8 }
                    onPress = { handleToggleRaiseHand }
                    style = { [
                        sheetStyles.raiseHandPill,
                        raisedHand && sheetStyles.raiseHandPillActive
                    ] }>
                    <Text style = { sheetStyles.emojiLg }>✋</Text>
                    <Text style = { sheetStyles.raiseHandLabel }>
                        { raisedHand ? 'Lower hand' : 'Raise hand' }
                    </Text>
                </TouchableOpacity>

                { QUICK_REACTIONS.map(item => (
                    <TouchableOpacity
                        key = { item.id }
                        accessibilityLabel = { item.id }
                        accessibilityRole = 'button'
                        activeOpacity = { 0.75 }
                        onPress = { () => triggerReaction(item.key) }
                        style = { sheetStyles.quickEmojiBtn }>
                        <Text style = { sheetStyles.emojiLg }>{ item.emoji }</Text>
                    </TouchableOpacity>
                )) }

                <TouchableOpacity
                    accessibilityLabel = 'More reactions'
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => setViewMode('reactions') }
                    style = { sheetStyles.moreDotsCircle }>
                    <Icon
                        src = { IconDotsHorizontal }
                        style = { sheetStyles.smallIconWhite } />
                </TouchableOpacity>
            </View>

            {/* 3-Column Grid */}
            <View style = { sheetStyles.grid }>
                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => {
                        closeSheet();
                        navigate(screen.conference.participants);
                    } }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconUsers }
                            style = { sheetStyles.gridIcon } />
                        <View style = { sheetStyles.countBadge }>
                            <Text style = { sheetStyles.countBadgeText }>{ participantCount }</Text>
                        </View>
                    </View>
                    <Text style = { sheetStyles.gridLabel }>Participants</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { handleToggleScreenShare }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconScreenshare }
                            style = { [
                                sheetStyles.gridIcon,
                                isSharingScreen && { color: '#60A5FA' }
                            ] } />
                    </View>
                    <Text style = { sheetStyles.gridLabel }>
                        { isSharingScreen ? 'Stop share' : 'Start share' }
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => {
                        dispatch(toggleRequestingSubtitles());
                        closeSheet();
                    } }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconSubtitles }
                            style = { [
                                sheetStyles.gridIcon,
                                captionsEnabled && { color: '#60A5FA' }
                            ] } />
                    </View>
                    <Text style = { sheetStyles.gridLabel }>
                        { captionsEnabled ? 'Hide captions' : 'Show captions' }
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => {
                        dispatch(toggleTileView());
                        closeSheet();
                    } }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconTileView }
                            style = { [
                                sheetStyles.gridIcon,
                                tileViewEnabled && { color: '#60A5FA' }
                            ] } />
                    </View>
                    <Text style = { sheetStyles.gridLabel }>Apps</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => setViewMode('info') }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconInfoCircle }
                            style = { sheetStyles.gridIcon } />
                    </View>
                    <Text style = { sheetStyles.gridLabel }>Meeting info</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => {
                        closeSheet();
                        navigate(screen.conference.security);
                    } }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconSecurityOn }
                            style = { sheetStyles.gridIcon } />
                    </View>
                    <Text style = { sheetStyles.gridLabel }>Host tools</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => {
                        closeSheet();
                        navigate(screen.settings.main);
                    } }
                    style = { sheetStyles.gridCell }>
                    <View style = { sheetStyles.gridIconWrap }>
                        <Icon
                            src = { IconGear }
                            style = { sheetStyles.gridIcon } />
                    </View>
                    <Text style = { sheetStyles.gridLabel }>Settings</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderReactionsView = () => (
        <View style = { sheetStyles.container }>
            <View style = { sheetStyles.grabber } />

            <View style = { sheetStyles.subHeaderRow }>
                <TouchableOpacity
                    accessibilityLabel = 'Close reactions'
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { () => setViewMode('more') }
                    style = { sheetStyles.subHeaderCloseBtn }>
                    <Icon
                        src = { IconCloseLarge }
                        style = { sheetStyles.smallIconWhite } />
                </TouchableOpacity>
                <Text style = { sheetStyles.subHeaderTitle }>Reactions</Text>
                <View style = { sheetStyles.subHeaderSpacer } />
            </View>

            <TouchableOpacity
                accessibilityRole = 'button'
                activeOpacity = { 0.8 }
                onPress = { handleToggleRaiseHand }
                style = { [
                    sheetStyles.fullRaiseHandBtn,
                    raisedHand && sheetStyles.raiseHandPillActive
                ] }>
                <Text style = { sheetStyles.emojiLg }>✋</Text>
                <Text style = { sheetStyles.raiseHandLabel }>
                    { raisedHand ? 'Lower hand' : 'Raise hand' }
                </Text>
            </TouchableOpacity>

            <View style = { sheetStyles.statusChipsRow }>
                { STATUS_REACTIONS.map(item => (
                    <TouchableOpacity
                        key = { item.id }
                        accessibilityRole = 'button'
                        activeOpacity = { 0.75 }
                        onPress = { () => triggerReaction(item.key) }
                        style = { sheetStyles.statusSquareBtn }>
                        <Text style = { sheetStyles.emojiLg }>{ item.emoji }</Text>
                    </TouchableOpacity>
                )) }
            </View>

            <View style = { sheetStyles.reactionSectionCard }>
                <Text style = { sheetStyles.reactionSectionLabel }>REACTIONS</Text>
                <View style = { sheetStyles.reactionEmojiRow }>
                    { ALL_REACTIONS.map(item => (
                        <TouchableOpacity
                            key = { item.id }
                            accessibilityRole = 'button'
                            activeOpacity = { 0.75 }
                            onPress = { () => triggerReaction(item.key) }
                            style = { sheetStyles.emojiBtn }>
                            <Text style = { sheetStyles.emojiXl }>{ item.emoji }</Text>
                        </TouchableOpacity>
                    )) }
                    <TouchableOpacity
                        accessibilityRole = 'button'
                        activeOpacity = { 0.75 }
                        onPress = { () => {
                            if (gifEnabled) {
                                closeSheet();
                                navigate(screen.conference.gifsMenu);
                            } else {
                                triggerReaction('boo');
                            }
                        } }
                        style = { sheetStyles.emojiBtn }>
                        <Icon
                            src = { IconDotsHorizontal }
                            style = { sheetStyles.smallIconWhite } />
                    </TouchableOpacity>
                </View>
            </View>

            <View style = { sheetStyles.reactionSectionCard }>
                <Text style = { sheetStyles.reactionSectionLabel }>SEND WITH EFFECT</Text>
                <View style = { sheetStyles.reactionEmojiRow }>
                    { EFFECT_REACTIONS.map(item => (
                        <TouchableOpacity
                            key = { item.id }
                            accessibilityRole = 'button'
                            activeOpacity = { 0.75 }
                            onPress = { () => triggerReaction(item.key) }
                            style = { sheetStyles.emojiBtn }>
                            <Text style = { sheetStyles.emojiXl }>{ item.emoji }</Text>
                        </TouchableOpacity>
                    )) }
                    <TouchableOpacity
                        accessibilityRole = 'button'
                        activeOpacity = { 0.75 }
                        onPress = { () => triggerReaction('surprised') }
                        style = { sheetStyles.emojiBtn }>
                        <Icon
                            src = { IconDotsHorizontal }
                            style = { sheetStyles.smallIconWhite } />
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );

    return (
        <BottomSheet
            addScrollViewPadding = { false }
            style = { sheetStyles.sheetSurface as ViewStyle }>
            { Platform.OS === 'ios' && ScreenCapturePickerView ? (
                <ScreenCapturePickerView
                    ref = { screenCapturePickerRef }
                    style = { sheetStyles.hiddenPicker } />
            ) : null }
            { viewMode === 'more' && renderMoreView() }
            { viewMode === 'reactions' && renderReactionsView() }
            { viewMode === 'info' && <MeetingInfoSheetContent onClose = { closeSheet } /> }
        </BottomSheet>
    );
}

export default OverflowMenu;

const sheetStyles = StyleSheet.create({
    sheetSurface: {
        backgroundColor: 'rgba(28, 28, 32, 0.94)',
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        paddingHorizontal: 0
    },
    container: {
        paddingHorizontal: 18,
        paddingTop: 10,
        paddingBottom: 24
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.28)',
        marginBottom: 16
    },
    topReactionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 22
    },
    raiseHandPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 999,
        paddingHorizontal: 18,
        height: 44
    },
    raiseHandPillActive: {
        backgroundColor: '#2563EB'
    },
    raiseHandLabel: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '500'
    },
    quickEmojiBtn: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center'
    },
    moreDotsCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    smallIconWhite: {
        color: '#FFFFFF',
        fontSize: 18
    },
    emojiLg: {
        fontSize: 22
    },
    emojiXl: {
        fontSize: 25
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap'
    },
    gridCell: {
        width: '33.33%',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 8
    },
    gridIconWrap: {
        width: 42,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center'
    },
    gridIcon: {
        color: '#FFFFFF',
        fontSize: 25
    },
    countBadge: {
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 3
    },
    countBadgeText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontWeight: '700'
    },
    gridLabel: {
        color: 'rgba(255, 255, 255, 0.88)',
        fontSize: 13,
        fontWeight: '500',
        textAlign: 'center'
    },
    subHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16
    },
    subHeaderCloseBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    subHeaderTitle: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '600'
    },
    subHeaderSpacer: {
        width: 38
    },
    fullRaiseHandBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 999,
        height: 46,
        marginBottom: 12
    },
    statusChipsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 14
    },
    statusSquareBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    reactionSectionCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 14,
        marginBottom: 12,
        gap: 12
    },
    reactionSectionLabel: {
        color: 'rgba(255, 255, 255, 0.88)',
        fontSize: 12.5,
        fontWeight: '700',
        letterSpacing: 0.4
    },
    reactionEmojiRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between'
    },
    emojiBtn: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center'
    },
    hiddenPicker: {
        position: 'absolute',
        width: 1,
        height: 1,
        opacity: 0
    }
});
