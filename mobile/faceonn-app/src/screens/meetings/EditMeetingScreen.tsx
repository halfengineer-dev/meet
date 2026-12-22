import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { normalizeAxiosError } from '@/api/client';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'EditMeeting'>;

export function EditMeetingScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();
  const { meetingId } = route.params;

  const { data, isLoading } = useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => meetingService.getMeetingDetails(meetingId),
  });

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [duration, setDuration] = useState('30');
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [joinBeforeHost, setJoinBeforeHost] = useState(false);
  const [muteOnEntry, setMuteOnEntry] = useState(false);
  const [allowChat, setAllowChat] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.meeting) {
      const m = data.meeting;
      setTitle(m.title);
      setDescription(m.description || '');
      const dt = dayjs(m.scheduledAt || m.createdAt);
      setDateStr(dt.format('YYYY-MM-DD'));
      setTimeStr(dt.format('HH:mm'));
      setDuration(String(m.durationMinutes));
      setWaitingRoom(m.settings.waitingRoomEnabled);
      setJoinBeforeHost(m.settings.joinBeforeHost);
      setMuteOnEntry(m.settings.muteOnEntry);
      setAllowChat(m.settings.allowChat);
    }
  }, [data]);

  const updateMutation = useMutation({
    mutationFn: () => {
      const iso = new Date(`${dateStr.trim()}T${timeStr.trim()}:00`).toISOString();
      return meetingService.updateMeeting(meetingId, {
        title: title.trim(),
        description: description.trim(),
        scheduledAt: iso,
        durationMinutes: Math.max(5, Number(duration) || 30),
        waitingRoomEnabled: waitingRoom,
        joinBeforeHost,
        muteOnEntry,
        allowChat,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meetings'] });
      qc.invalidateQueries({ queryKey: ['meeting', meetingId] });
      navigation.goBack();
    },
    onError: err => {
      setError(normalizeAxiosError(err).message);
    },
  });

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('meetings.editTitle')} onBack={() => navigation.goBack()} />}>
      {isLoading ? (
        <ClayCard style={{ marginTop: 16 }}>
          <Skeleton height={22} width="60%" />
          <Skeleton height={44} width="100%" style={{ marginTop: 14 }} />
        </ClayCard>
      ) : (
        <ClayCard elevated style={styles.card}>
          <ClayInput label={t('meetings.meetingTitle')} value={title} onChangeText={setTitle} />
          <ClayInput label={t('meetings.description')} value={description} onChangeText={setDescription} multiline />

          <View style={styles.row2}>
            <ClayInput label="Date (YYYY-MM-DD)" value={dateStr} onChangeText={setDateStr} containerStyle={{ flex: 1 }} />
            <ClayInput label="Time (HH:MM)" value={timeStr} onChangeText={setTimeStr} containerStyle={{ flex: 1 }} />
          </View>

          <ClayInput
            label={t('meetings.duration')}
            keyboardType="number-pad"
            value={duration}
            onChangeText={setDuration}
          />

          <View style={styles.toggleRow}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textPrimary }]}>
              {t('meetings.waitingRoom')}
            </Text>
            <Switch value={waitingRoom} onValueChange={setWaitingRoom} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textPrimary }]}>
              {t('meetings.joinBeforeHost')}
            </Text>
            <Switch value={joinBeforeHost} onValueChange={setJoinBeforeHost} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textPrimary }]}>
              {t('meetings.muteOnEntry')}
            </Text>
            <Switch value={muteOnEntry} onValueChange={setMuteOnEntry} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textPrimary }]}>
              {t('meetings.allowChat')}
            </Text>
            <Switch value={allowChat} onValueChange={setAllowChat} />
          </View>

          {error ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
          ) : null}

          <ClayButton
            title={t('common.save')}
            size="lg"
            loading={updateMutation.isPending}
            onPress={() => {
              setError(null);
              updateMutation.mutate();
            }}
          />
        </ClayCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 14,
    gap: 14,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
