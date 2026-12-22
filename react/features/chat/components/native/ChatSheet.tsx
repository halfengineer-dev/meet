import React, { useMemo, useRef, useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { getConferenceName } from '../../../base/conference/functions';
import { hideSheet } from '../../../base/dialog/actions';
import Icon from '../../../base/icons/components/Icon';
import {
    IconArrowDown,
    IconArrowUp,
    IconBell,
    IconCloseLarge,
    IconImage,
    IconPlus,
    IconSecurityOn,
    IconSend,
    IconShareDoc,
    IconUsers,
} from '../../../base/icons/svg';
import { getRemoteParticipants } from '../../../base/participants/functions';
import { IParticipant } from '../../../base/participants/types';
import { isGifEnabled } from '../../../gifs/functions.native';
import { navigate } from '../../../mobile/navigation/components/conference/ConferenceNavigationContainerRef';
import { screen } from '../../../mobile/navigation/routes';
import { closeChat, sendMessage, setPrivateMessageRecipient } from '../../actions.native';
import { isSendGroupChatDisabled, isSendPrivateChatDisabled } from '../../functions';

import MessageContainer from './MessageContainer';

/**
 * Full-height rounded translucent bottom sheet for in-meeting chat, including the
 * Add Media tray (+ Photo / File / GIF) matching the Faceonn call chat design.
 */
function ChatSheet() {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const inputRef = useRef<TextInput>(null);

    const [ text, setText ] = useState('');
    const [ expanded, setExpanded ] = useState(false);
    const [ notificationsMuted, setNotificationsMuted ] = useState(false);
    const [ showNewChatPicker, setShowNewChatPicker ] = useState(false);
    const [ mediaTrayOpen, setMediaTrayOpen ] = useState(false);
    const [ showAudienceInfo, setShowAudienceInfo ] = useState(false);
    const [ mediaDraftKind, setMediaDraftKind ] = useState<'photo' | 'file' | null>(null);
    const [ mediaUrl, setMediaUrl ] = useState('');

    const faceonnTheme = useSelector((state: IReduxState) => state['features/base/config'].faceonnTheme);
    const conferenceName = useSelector(getConferenceName);
    const messages = useSelector((state: IReduxState) => state['features/chat'].messages);
    const privateRecipient = useSelector((state: IReduxState) => state['features/chat'].privateMessageRecipient);
    const isGroupDisabled = useSelector(isSendGroupChatDisabled);
    const isPrivateDisabled = useSelector(isSendPrivateChatDisabled);
    const remoteParticipantsMap = useSelector(getRemoteParticipants);
    const gifEnabled = useSelector(isGifEnabled);

    const remoteParticipants = useMemo(
        () => Array.from(remoteParticipantsMap?.values() || []),
        [ remoteParticipantsMap ]
    );

    const meetingTitle = faceonnTheme?.meetingTitle || conferenceName || 'Faceonn Meeting';
    const sendDisabled = privateRecipient ? isPrivateDisabled : isGroupDisabled;
    const canSend = Boolean(text.trim()) && !sendDisabled;

    const handleClose = () => {
        dispatch(closeChat());
        dispatch(hideSheet());
    };

    const handleSend = () => {
        const trimmed = text.trim();

        if (!trimmed || sendDisabled) {
            return;
        }
        dispatch(sendMessage(trimmed));
        setText('');
    };

    const handleSelectRecipient = (participant?: IParticipant) => {
        dispatch(setPrivateMessageRecipient(participant));
        setShowNewChatPicker(false);
    };

    const handleSendMediaLink = () => {
        const trimmedUrl = mediaUrl.trim();

        if (!trimmedUrl) {
            return;
        }
        const prefix = mediaDraftKind === 'photo' ? '[Photo] ' : '[File] ';

        dispatch(sendMessage(`${prefix}${trimmedUrl}`));
        setMediaUrl('');
        setMediaDraftKind(null);
        setMediaTrayOpen(false);
    };

    const handleOpenGif = () => {
        if (gifEnabled) {
            dispatch(hideSheet());
            navigate(screen.conference.gifsMenu);
            return;
        }
        Alert.alert('GIFs', 'Select a reaction emoji from More → Reactions or paste a GIF link below.', [
            { text: 'OK' }
        ]);
    };

    return (
        <View style = { styles.overlay }>
            <Pressable
                accessibilityLabel = 'Close chat'
                onPress = { handleClose }
                style = { styles.backdropTap } />

            <KeyboardAvoidingView
                behavior = { Platform.OS === 'ios' ? 'padding' : undefined }
                style = { [
                    styles.sheet,
                    {
                        height: expanded ? '88%' : '74%',
                        paddingBottom: Math.max(insets.bottom, 10)
                    }
                ] }>
                <View style = { styles.grabber } />

                {/* Header Row */}
                <View style = { styles.headerRow }>
                    <TouchableOpacity
                        accessibilityLabel = 'Close chat'
                        accessibilityRole = 'button'
                        activeOpacity = { 0.75 }
                        onPress = { handleClose }
                        style = { styles.circleHeaderBtn }>
                        <Icon
                            src = { IconCloseLarge }
                            style = { styles.headerIcon } />
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity = { 0.75 }
                        onPress = { () => setExpanded(prev => !prev) }
                        style = { styles.titleCluster }>
                        <Text
                            numberOfLines = { 1 }
                            style = { styles.headerTitle }>
                            { meetingTitle }
                        </Text>
                        <View style = { styles.chevronCircle }>
                            <Icon
                                src = { expanded ? IconArrowDown : IconArrowUp }
                                style = { styles.chevronIcon } />
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        accessibilityLabel = { notificationsMuted ? 'Unmute chat notifications' : 'Mute chat notifications' }
                        accessibilityRole = 'button'
                        activeOpacity = { 0.75 }
                        onPress = { () => setNotificationsMuted(prev => !prev) }
                        style = { [
                            styles.circleHeaderBtn,
                            notificationsMuted && styles.circleBtnActive
                        ] }>
                        <Icon
                            src = { IconBell }
                            style = { [
                                styles.headerIcon,
                                notificationsMuted && { opacity: 0.55 }
                            ] } />
                    </TouchableOpacity>
                </View>

                {/* Recipient Bar: Everyone + New Chat */}
                <View style = { styles.recipientsWrap }>
                    <ScrollView
                        contentContainerStyle = { styles.recipientsScroll }
                        horizontal = { true }
                        showsHorizontalScrollIndicator = { false }>
                        <TouchableOpacity
                            accessibilityRole = 'button'
                            activeOpacity = { 0.8 }
                            onPress = { () => handleSelectRecipient(undefined) }
                            style = { styles.recipientItem }>
                            <View
                                style = { [
                                    styles.recipientCircle,
                                    !privateRecipient && styles.recipientCircleSelected
                                ] }>
                                <Icon
                                    src = { IconUsers }
                                    style = { styles.recipientIcon } />
                            </View>
                            <Text style = { styles.recipientLabel }>Everyone</Text>
                        </TouchableOpacity>

                        <View style = { styles.recipientDivider } />

                        <TouchableOpacity
                            accessibilityRole = 'button'
                            activeOpacity = { 0.8 }
                            onPress = { () => setShowNewChatPicker(prev => !prev) }
                            style = { styles.recipientItem }>
                            <View
                                style = { [
                                    styles.recipientCircle,
                                    showNewChatPicker && styles.recipientCircleSelected
                                ] }>
                                <Icon
                                    src = { IconPlus }
                                    style = { styles.recipientIcon } />
                            </View>
                            <Text style = { styles.recipientLabelMuted }>New chat</Text>
                        </TouchableOpacity>

                        { privateRecipient && (
                            <TouchableOpacity
                                accessibilityRole = 'button'
                                activeOpacity = { 0.8 }
                                onPress = { () => handleSelectRecipient(privateRecipient) }
                                style = { styles.recipientItem }>
                                <View style = { [ styles.recipientCircle, styles.recipientCircleSelected ] }>
                                    <Text style = { styles.initialsText }>
                                        { (privateRecipient.name || 'P').slice(0, 2).toUpperCase() }
                                    </Text>
                                </View>
                                <Text
                                    numberOfLines = { 1 }
                                    style = { styles.recipientLabel }>
                                    { privateRecipient.name || 'Private' }
                                </Text>
                            </TouchableOpacity>
                        ) }
                    </ScrollView>

                    { showNewChatPicker && (
                        <View style = { styles.dmPickerBar }>
                            { remoteParticipants.length === 0 ? (
                                <Text style = { styles.dmEmptyText }>
                                    No other participants in this meeting yet
                                </Text>
                            ) : (
                                <ScrollView
                                    horizontal = { true }
                                    showsHorizontalScrollIndicator = { false }>
                                    { remoteParticipants.map(p => (
                                        <TouchableOpacity
                                            key = { p.id }
                                            onPress = { () => handleSelectRecipient(p) }
                                            style = { styles.dmChip }>
                                            <Text style = { styles.dmChipText }>{ p.name || 'Participant' }</Text>
                                        </TouchableOpacity>
                                    )) }
                                </ScrollView>
                            ) }
                        </View>
                    ) }
                </View>

                {/* Messages Feed */}
                <View style = { styles.messagesContainer }>
                    {/* @ts-ignore */}
                    <MessageContainer messages = { messages } />
                </View>

                {/* Bottom Input Composer */}
                <View style = { styles.composerOuter }>
                    { mediaDraftKind && (
                        <View style = { styles.mediaDraftBar }>
                            <TextInput
                                autoFocus = { true }
                                onChangeText = { setMediaUrl }
                                onSubmitEditing = { handleSendMediaLink }
                                placeholder = {
                                    mediaDraftKind === 'photo'
                                        ? 'Paste image link to share...'
                                        : 'Paste document/file link to share...'
                                }
                                placeholderTextColor = 'rgba(255, 255, 255, 0.45)'
                                style = { styles.mediaDraftInput }
                                value = { mediaUrl } />
                            <TouchableOpacity
                                onPress = { handleSendMediaLink }
                                style = { styles.mediaDraftSend }>
                                <Text style = { styles.mediaDraftSendText }>Share</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress = { () => {
                                    setMediaDraftKind(null);
                                    setMediaUrl('');
                                } }
                                style = { styles.mediaDraftCancel }>
                                <Icon
                                    src = { IconCloseLarge }
                                    style = { styles.smallIcon } />
                            </TouchableOpacity>
                        </View>
                    ) }

                    { mediaTrayOpen ? (
                        <View style = { styles.composerBoxExpanded }>
                            <TextInput
                                ref = { inputRef }
                                multiline = { true }
                                onChangeText = { setText }
                                placeholder = {
                                    privateRecipient
                                        ? `Message ${privateRecipient.name || 'participant'}`
                                        : 'Message everyone'
                                }
                                placeholderTextColor = 'rgba(255, 255, 255, 0.45)'
                                style = { styles.inputExpanded }
                                value = { text } />

                            <View style = { styles.composerBottomActions }>
                                <View style = { styles.leftActionsCluster }>
                                    <TouchableOpacity
                                        accessibilityLabel = 'Toggle add media'
                                        accessibilityRole = 'button'
                                        activeOpacity = { 0.8 }
                                        onPress = { () => setMediaTrayOpen(false) }
                                        style = { [ styles.plusCircleBtn, styles.plusCircleBtnActive ] }>
                                        <Icon
                                            src = { IconPlus }
                                            style = { styles.plusIcon } />
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        accessibilityLabel = 'Text input'
                                        accessibilityRole = 'button'
                                        activeOpacity = { 0.8 }
                                        onPress = { () => {
                                            setMediaTrayOpen(false);
                                            setTimeout(() => inputRef.current?.focus(), 60);
                                        } }
                                        style = { styles.aaBtn }>
                                        <Text style = { styles.aaText }>Aa</Text>
                                    </TouchableOpacity>
                                </View>

                                <TouchableOpacity
                                    accessibilityLabel = 'Send message'
                                    accessibilityRole = 'button'
                                    disabled = { !canSend }
                                    onPress = { handleSend }
                                    style = { [
                                        styles.sendBtn,
                                        canSend && styles.sendBtnActive
                                    ] }>
                                    <Icon
                                        src = { IconSend }
                                        style = { [
                                            styles.sendIcon,
                                            !canSend && { opacity: 0.4 }
                                        ] } />
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <View style = { styles.composerBox }>
                            <TouchableOpacity
                                accessibilityLabel = 'Add media'
                                accessibilityRole = 'button'
                                activeOpacity = { 0.8 }
                                onPress = { () => setMediaTrayOpen(true) }
                                style = { styles.plusCircleBtn }>
                                <Icon
                                    src = { IconPlus }
                                    style = { styles.plusIcon } />
                            </TouchableOpacity>

                            <TextInput
                                ref = { inputRef }
                                editable = { !sendDisabled }
                                onChangeText = { setText }
                                onSubmitEditing = { handleSend }
                                placeholder = {
                                    privateRecipient
                                        ? `Message ${privateRecipient.name || 'participant'}`
                                        : 'Message everyone'
                                }
                                placeholderTextColor = 'rgba(255, 255, 255, 0.45)'
                                returnKeyType = 'send'
                                style = { styles.inputCompact }
                                value = { text } />

                            <TouchableOpacity
                                accessibilityLabel = 'Send message'
                                accessibilityRole = 'button'
                                disabled = { !canSend }
                                onPress = { handleSend }
                                style = { [
                                    styles.sendBtn,
                                    canSend && styles.sendBtnActive
                                ] }>
                                <Icon
                                    src = { IconSend }
                                    style = { [
                                        styles.sendIcon,
                                        !canSend && { opacity: 0.4 }
                                    ] } />
                            </TouchableOpacity>
                        </View>
                    ) }

                    {/* Bottom Tray: either Add Media (Photo / File / GIF) OR "Who can see your messages?" */}
                    { mediaTrayOpen ? (
                        <View style = { styles.mediaTray }>
                            <TouchableOpacity
                                accessibilityRole = 'button'
                                activeOpacity = { 0.75 }
                                onPress = { () => setMediaDraftKind('photo') }
                                style = { styles.mediaTrayItem }>
                                <Icon
                                    src = { IconImage }
                                    style = { styles.mediaTrayIcon } />
                                <Text style = { styles.mediaTrayLabel }>Photo</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole = 'button'
                                activeOpacity = { 0.75 }
                                onPress = { () => setMediaDraftKind('file') }
                                style = { styles.mediaTrayItem }>
                                <Icon
                                    src = { IconShareDoc }
                                    style = { styles.mediaTrayIcon } />
                                <Text style = { styles.mediaTrayLabel }>File</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole = 'button'
                                activeOpacity = { 0.75 }
                                onPress = { handleOpenGif }
                                style = { styles.mediaTrayItem }>
                                <View style = { styles.gifBadgeBox }>
                                    <Text style = { styles.gifBadgeText }>GIF</Text>
                                </View>
                                <Text style = { styles.mediaTrayLabel }>GIF</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View>
                            <TouchableOpacity
                                activeOpacity = { 0.75 }
                                onPress = { () => setShowAudienceInfo(prev => !prev) }
                                style = { styles.audienceRow }>
                                <Icon
                                    src = { IconSecurityOn }
                                    style = { styles.audienceIcon } />
                                <Text style = { styles.audienceText }>Who can see your messages?</Text>
                            </TouchableOpacity>
                            { showAudienceInfo && (
                                <Text style = { styles.audienceDetailText }>
                                    { privateRecipient
                                        ? `Direct messages are visible only to ${privateRecipient.name || 'this participant'}.`
                                        : 'Messages sent to Everyone can be seen by all participants in this meeting.' }
                                </Text>
                            ) }
                        </View>
                    ) }
                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

export default ChatSheet;

const styles = StyleSheet.create({
    overlay: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
        justifyContent: 'flex-end',
        zIndex: 90
    },
    backdropTap: {
        flex: 1
    },
    sheet: {
        backgroundColor: 'rgba(26, 26, 30, 0.96)',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        paddingTop: 10
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.28)',
        marginBottom: 12
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        marginBottom: 14
    },
    circleHeaderBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    circleBtnActive: {
        backgroundColor: 'rgba(37, 99, 235, 0.45)'
    },
    headerIcon: {
        color: '#FFFFFF',
        fontSize: 18
    },
    titleCluster: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
        gap: 8
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 16.5,
        fontWeight: '600',
        flexShrink: 1
    },
    chevronCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    chevronIcon: {
        color: '#FFFFFF',
        fontSize: 14
    },
    recipientsWrap: {
        borderBottomWidth: 0.5,
        borderBottomColor: 'rgba(255, 255, 255, 0.1)',
        paddingBottom: 12
    },
    recipientsScroll: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: 14
    },
    recipientItem: {
        alignItems: 'center',
        gap: 6,
        maxWidth: 64
    },
    recipientCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent'
    },
    recipientCircleSelected: {
        borderColor: '#FFFFFF',
        backgroundColor: 'rgba(255, 255, 255, 0.16)'
    },
    recipientIcon: {
        color: '#FFFFFF',
        fontSize: 20
    },
    initialsText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700'
    },
    recipientLabel: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '500'
    },
    recipientLabelMuted: {
        color: 'rgba(255, 255, 255, 0.65)',
        fontSize: 12
    },
    recipientDivider: {
        width: 1,
        height: 30,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        marginBottom: 16
    },
    dmPickerBar: {
        paddingHorizontal: 16,
        paddingTop: 10
    },
    dmEmptyText: {
        color: 'rgba(255, 255, 255, 0.55)',
        fontSize: 12.5
    },
    dmChip: {
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        marginRight: 8
    },
    dmChipText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '500'
    },
    messagesContainer: {
        flex: 1
    },
    composerOuter: {
        paddingTop: 8,
        paddingHorizontal: 12
    },
    mediaDraftBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(42, 42, 48, 0.96)',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginBottom: 8
    },
    mediaDraftInput: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 14,
        paddingVertical: 4
    },
    mediaDraftSend: {
        backgroundColor: '#2563EB',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 6
    },
    mediaDraftSendText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600'
    },
    mediaDraftCancel: {
        padding: 4
    },
    smallIcon: {
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: 16
    },
    composerBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(42, 42, 48, 0.94)',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        paddingHorizontal: 10,
        paddingVertical: 8,
        gap: 10
    },
    composerBoxExpanded: {
        backgroundColor: 'rgba(42, 42, 48, 0.94)',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        paddingHorizontal: 14,
        paddingVertical: 10,
        gap: 10
    },
    plusCircleBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 1.4,
        borderColor: 'rgba(255, 255, 255, 0.7)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    plusCircleBtnActive: {
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        borderColor: '#FFFFFF'
    },
    plusIcon: {
        color: '#FFFFFF',
        fontSize: 16
    },
    inputCompact: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 15.5,
        paddingVertical: 4
    },
    inputExpanded: {
        color: '#FFFFFF',
        fontSize: 15.5,
        minHeight: 36,
        maxHeight: 84,
        textAlignVertical: 'top'
    },
    composerBottomActions: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between'
    },
    leftActionsCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14
    },
    aaBtn: {
        paddingHorizontal: 4,
        paddingVertical: 2
    },
    aaText: {
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: 19,
        fontWeight: '400'
    },
    sendBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    sendBtnActive: {
        backgroundColor: '#2563EB'
    },
    sendIcon: {
        color: '#FFFFFF',
        fontSize: 17
    },
    audienceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingTop: 12,
        paddingBottom: 4
    },
    audienceIcon: {
        color: '#60A5FA',
        fontSize: 15
    },
    audienceText: {
        color: 'rgba(255, 255, 255, 0.55)',
        fontSize: 13
    },
    audienceDetailText: {
        color: 'rgba(255, 255, 255, 0.55)',
        fontSize: 11.5,
        textAlign: 'center',
        marginTop: 4
    },
    mediaTray: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        borderTopWidth: 0.5,
        borderTopColor: 'rgba(255, 255, 255, 0.1)',
        marginTop: 10,
        paddingTop: 14,
        paddingBottom: 6
    },
    mediaTrayItem: {
        alignItems: 'center',
        gap: 6,
        minWidth: 72
    },
    mediaTrayIcon: {
        color: 'rgba(255, 255, 255, 0.85)',
        fontSize: 22
    },
    mediaTrayLabel: {
        color: 'rgba(255, 255, 255, 0.68)',
        fontSize: 12,
        fontWeight: '500'
    },
    gifBadgeBox: {
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: 'rgba(255, 255, 255, 0.85)'
    },
    gifBadgeText: {
        color: 'rgba(255, 255, 255, 0.9)',
        fontSize: 11.5,
        fontWeight: '800',
        letterSpacing: 0.5
    }
});
