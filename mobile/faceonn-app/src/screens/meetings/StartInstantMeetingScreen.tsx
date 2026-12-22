import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { Video } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { meetingService } from '@/api/meetingService';
import { normalizeAxiosError } from '@/api/client';
import { useMeetingStore } from '@/store/useMeetingStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'StartInstantMeeting'>;

export function StartInstantMeetingScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const setActiveJoinResult = useMeetingStore(state => state.setActiveJoinResult);
  const setPrejoinMediaState = useMeetingStore(state => state.setPrejoinMediaState);
  const defaultAudioMuted = usePreferencesStore(state => state.audioMutedDefault);
  const defaultVideoMuted = usePreferencesStore(state => state.videoMutedDefault);

  const [title, setTitle] = useState(
    route.params?.initialTitle || `${user?.name ? `${user.name}'s` : 'Faceonn'} Meeting`,
  );
  const [videoOn, setVideoOn] = useState(!defaultVideoMuted);
  const [micOn, setMicOn] = useState(!defaultAudioMuted);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await meetingService.createInstantMeeting(title.trim() || undefined);
      setActiveJoinResult(result, { isGuest: false });
      setPrejoinMediaState({
        audioMuted: !micOn,
        videoMuted: !videoOn,
      });
      navigation.replace('Prejoin', {
        roomId: result.meeting.roomId,
        occurrenceId: result.occurrence.id,
      });
    } catch (err) {
      setError(normalizeAxiosError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('meetings.createInstantTitle')} onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View style={[styles.badgeIcon, { backgroundColor: theme.colors.primarySoft }]}>
          <Video size={28} color={theme.colors.primary} />
        </View>

        <ClayInput
          label={t('meetings.meetingTitle')}
          placeholder={t('meetings.meetingTitlePlaceholder')}
          value={title}
          onChangeText={setTitle}
        />

        <View style={styles.toggles}>
          <View style={styles.toggleRow}>
            <Text style={[theme.typography.body, { color: theme.colors.textPrimary }]}>
              Start with Video On
            </Text>
            <Switch
              value={videoOn}
              onValueChange={setVideoOn}
              trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[theme.typography.body, { color: theme.colors.textPrimary }]}>
              Start with Microphone On
            </Text>
            <Switch
              value={micOn}
              onValueChange={setMicOn}
              trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            />
          </View>
        </View>

        {error ? (
          <Text style={[theme.typography.bodySmall, { color: theme.colors.danger, marginBottom: 12 }]}>
            {error}
          </Text>
        ) : null}

        <ClayButton
          title={t('meetings.startNow')}
          size="lg"
          loading={loading}
          onPress={handleStart}
        />
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 18,
    padding: 20,
    gap: 16,
  },
  badgeIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  toggles: {
    gap: 14,
    paddingVertical: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
