import React, { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useQuery } from '@tanstack/react-query';
import Clipboard from '@react-native-clipboard/clipboard';
import { CheckCircle2, Copy, Share2, Video } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'MeetingCreated'>;

export function MeetingCreatedScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const { meetingId, invitationText, roomUrl } = route.params;
  const [copied, setCopied] = useState(false);

  const { data } = useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => meetingService.getMeetingDetails(meetingId),
  });

  const meeting = data?.meeting;

  const handleCopy = () => {
    Clipboard.setString(data?.invitationText || invitationText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    await Share.share({
      message: data?.invitationText || invitationText,
      url: roomUrl,
    }).catch(() => {});
  };

  return (
    <ScreenContainer
      scroll
      header={<HeaderBar title={t('meetings.meetingCreated')} onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.successSoft }]}>
          <CheckCircle2 size={34} color={theme.colors.success} />
        </View>

        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }, styles.title]}>
          {meeting?.title || 'Meeting Scheduled'}
        </Text>

        {meeting?.scheduledAt ? (
          <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.sub]}>
            {dayjs(meeting.scheduledAt).format('ddd, MMM D, YYYY • h:mm A')} ({meeting.durationMinutes} min)
          </Text>
        ) : null}

        <View
          style={[
            styles.infoPanel,
            { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border },
          ]}>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
            {t('meetings.meetingId')}
          </Text>
          <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
            {meeting?.roomId || '—'}
          </Text>

          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 10 }]}>
            {t('meetings.meetingLink')}
          </Text>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.primary }]}>
            {roomUrl}
          </Text>
        </View>

        <View style={styles.actions}>
          {meeting?.roomId ? (
            <ClayButton
              title={t('meetings.startNow')}
              size="lg"
              icon={<Video size={18} color="#FFFFFF" />}
              onPress={() => navigation.replace('WaitingRoom', { roomId: meeting.roomId })}
            />
          ) : null}
          <ClayButton
            title={copied ? t('common.copied') : t('meetings.copyInvite')}
            variant="secondary"
            icon={<Copy size={18} color={theme.colors.primary} />}
            onPress={handleCopy}
          />
          <ClayButton
            title={t('meetings.shareInvite')}
            variant="outline"
            icon={<Share2 size={18} color={theme.colors.textPrimary} />}
            onPress={handleShare}
          />
          <ClayButton
            title="View Meeting Details"
            variant="ghost"
            onPress={() => navigation.replace('MeetingDetails', { meetingId })}
          />
        </View>
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 18,
    padding: 20,
    alignItems: 'center',
  },
  iconBox: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    textAlign: 'center',
  },
  sub: {
    textAlign: 'center',
    marginTop: 6,
  },
  infoPanel: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginTop: 18,
    marginBottom: 20,
  },
  actions: {
    width: '100%',
    gap: 10,
  },
});
