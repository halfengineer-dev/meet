import React, { useState } from 'react';
import {
    Share,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    ViewStyle,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { getConferenceName } from '../../../base/conference/functions';
import { hideSheet } from '../../../base/dialog/actions';
import BottomSheet from '../../../base/dialog/components/native/BottomSheet';
import Icon from '../../../base/icons/components/Icon';
import { IconCloseLarge, IconShare } from '../../../base/icons/svg';
import { getLocalParticipant } from '../../../base/participants/functions';
import { copyText } from '../../../base/util/copyText.native';

function formatRoomDisplay(raw?: string): string {
    if (!raw) {
        return '—';
    }
    const digits = raw.replace(/\D/g, '');

    if (digits.length === 10 && raw === digits) {
        return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    }
    if (digits.length === 9 && raw === digits) {
        return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    }

    return raw;
}

interface IContentProps {
    onClose: () => void;
}

export function MeetingInfoSheetContent({ onClose }: IContentProps) {
    const [ copied, setCopied ] = useState(false);

    const faceonnTheme = useSelector((state: IReduxState) => state['features/base/config'].faceonnTheme);
    const conferenceName = useSelector(getConferenceName);
    const room = useSelector((state: IReduxState) => state['features/base/conference'].room);
    const locked = useSelector((state: IReduxState) => state['features/base/conference'].locked);
    const password = useSelector((state: IReduxState) => state['features/base/conference'].password);
    const localParticipant = useSelector(getLocalParticipant);
    const e2eeEnabled = useSelector((state: IReduxState) => Boolean(state['features/e2ee']?.enabled));

    const meetingTitle = faceonnTheme?.meetingTitle || conferenceName || 'Faceonn Meeting';
    const rawRoomId = faceonnTheme?.roomId || room || '';
    const meetingUrl = faceonnTheme?.meetingUrl || (rawRoomId ? `https://faceonn.com/join/${rawRoomId}` : 'https://faceonn.com');
    const passcodeDisplay = password || faceonnTheme?.passcode || (locked ? 'Protected' : 'None');
    const hostDisplay = faceonnTheme?.hostName || localParticipant?.name || 'Host';
    const participantIdRaw = localParticipant?.id || '';
    const participantIdDisplay = participantIdRaw.slice(0, 8).toUpperCase() || '—';
    const accentColor = faceonnTheme?.primary || '#60A5FA';

    const handleCopyLink = () => {
        copyText(meetingUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    const handleShare = () => {
        Share.share({
            message: `Join "${meetingTitle}" on Faceonn: ${meetingUrl}`,
        }).catch(() => {});
    };

    return (
        <View style = { sheetStyles.container }>
            <View style = { sheetStyles.grabber } />

            <View style = { sheetStyles.headerRow }>
                <TouchableOpacity
                    accessibilityLabel = 'Close meeting info'
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { onClose }
                    style = { sheetStyles.headerCircleBtn }>
                    <Icon
                        src = { IconCloseLarge }
                        style = { sheetStyles.headerIcon } />
                </TouchableOpacity>

                <Text style = { sheetStyles.headerTitle }>Meeting info</Text>

                <TouchableOpacity
                    accessibilityLabel = 'Share meeting link'
                    accessibilityRole = 'button'
                    activeOpacity = { 0.75 }
                    onPress = { handleShare }
                    style = { sheetStyles.headerCircleBtn }>
                    <Icon
                        src = { IconShare }
                        style = { sheetStyles.headerIcon } />
                </TouchableOpacity>
            </View>

            <Text
                numberOfLines = { 2 }
                style = { sheetStyles.title }>
                { meetingTitle }
            </Text>

            <TouchableOpacity
                accessibilityRole = 'button'
                activeOpacity = { 0.8 }
                onPress = { handleCopyLink }
                style = { sheetStyles.copyBtn }>
                <Text style = { [ sheetStyles.copyBtnText, { color: copied ? '#4ADE80' : accentColor } ] }>
                    { copied ? 'Meeting link copied' : 'Copy meeting link' }
                </Text>
            </TouchableOpacity>

            <View style = { sheetStyles.fieldBlock }>
                <Text style = { sheetStyles.fieldLabel }>Meeting ID</Text>
                <Text style = { sheetStyles.fieldValue }>{ formatRoomDisplay(rawRoomId) }</Text>
            </View>

            <View style = { sheetStyles.fieldBlock }>
                <Text style = { sheetStyles.fieldLabel }>Passcode</Text>
                <Text style = { sheetStyles.fieldValue }>{ passcodeDisplay }</Text>
            </View>

            <View style = { sheetStyles.fieldBlock }>
                <Text style = { sheetStyles.fieldLabel }>Host</Text>
                <Text style = { sheetStyles.fieldValue }>{ hostDisplay }</Text>
            </View>

            <View style = { sheetStyles.fieldBlock }>
                <Text style = { sheetStyles.fieldLabel }>Participant ID</Text>
                <Text style = { sheetStyles.fieldValue }>{ participantIdDisplay }</Text>
            </View>

            <View style = { sheetStyles.fieldBlock }>
                <Text style = { sheetStyles.fieldLabel }>Encryption</Text>
                <Text style = { sheetStyles.fieldValue }>{ e2eeEnabled ? 'End-to-End' : 'Enhanced' }</Text>
            </View>
        </View>
    );
}

export default function MeetingInfoSheet() {
    const dispatch = useDispatch();

    return (
        <BottomSheet
            addScrollViewPadding = { false }
            style = { sheetStyles.sheetSurface as ViewStyle }>
            <MeetingInfoSheetContent onClose = { () => dispatch(hideSheet()) } />
        </BottomSheet>
    );
}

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
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 28
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.28)',
        marginBottom: 14
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 20
    },
    headerCircleBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    headerIcon: {
        color: '#FFFFFF',
        fontSize: 18
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '600'
    },
    title: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '700',
        letterSpacing: -0.3,
        marginBottom: 14
    },
    copyBtn: {
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 999,
        paddingHorizontal: 18,
        paddingVertical: 11,
        marginBottom: 20
    },
    copyBtnText: {
        fontSize: 15,
        fontWeight: '600'
    },
    fieldBlock: {
        marginBottom: 16
    },
    fieldLabel: {
        color: 'rgba(255, 255, 255, 0.55)',
        fontSize: 13.5,
        marginBottom: 3
    },
    fieldValue: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '400'
    }
});
