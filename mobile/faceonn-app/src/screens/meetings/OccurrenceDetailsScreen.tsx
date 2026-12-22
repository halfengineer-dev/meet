import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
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
import { Badge } from '@/components/ui/Badge';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'OccurrenceDetails'>;

export function OccurrenceDetailsScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();
  const { meetingId, occurrenceId } = route.params;

  const { data } = useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => meetingService.getMeetingDetails(meetingId),
  });

  const occurrence = data?.occurrences.find(o => o.id === occurrenceId);
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [duration, setDuration] = useState('30');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (occurrence) {
      const start = dayjs(occurrence.scheduledAt);
      const end = dayjs(occurrence.scheduledEndAt);
      setDateStr(start.format('YYYY-MM-DD'));
      setTimeStr(start.format('HH:mm'));
      setDuration(String(Math.max(5, end.diff(start, 'minute'))));
    }
  }, [occurrence]);

  const updateMutation = useMutation({
    mutationFn: () => {
      const iso = new Date(`${dateStr.trim()}T${timeStr.trim()}:00`).toISOString();
      return meetingService.updateOccurrence(meetingId, occurrenceId, {
        scheduledAt: iso,
        durationMinutes: Math.max(5, Number(duration) || 30),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meeting', meetingId] });
      Alert.alert('Occurrence Updated', 'Only this occurrence was modified; the rest of the series is unchanged.');
    },
    onError: err => setError(normalizeAxiosError(err).message),
  });

  const cancelMutation = useMutation({
    mutationFn: () => meetingService.cancelOccurrence(meetingId, occurrenceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meeting', meetingId] });
      navigation.goBack();
    },
    onError: err => setError(normalizeAxiosError(err).message),
  });

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title="Occurrence Details" onBack={() => navigation.goBack()} />}>
      {occurrence && data?.meeting ? (
        <View style={styles.wrap}>
          <ClayCard elevated style={styles.card}>
            <View style={styles.topRow}>
              <Badge label={`OCCURRENCE #${occurrence.occurrenceNumber}`} tone="primary" />
              <Badge
                label={occurrence.status.toUpperCase()}
                tone={occurrence.status === 'cancelled' ? 'danger' : 'info'}
              />
            </View>
            <Text style={[theme.typography.h2, { color: theme.colors.textPrimary }]}>
              {data.meeting.title}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              Editing or cancelling this occurrence does not modify other occurrences in the recurring series.
            </Text>

            {occurrence.status !== 'cancelled' && occurrence.status !== 'ended' ? (
              <ClayButton
                title="Join This Occurrence"
                onPress={() =>
                  navigation.navigate('WaitingRoom', {
                    roomId: data.meeting.roomId,
                    occurrenceId: occurrence.id,
                  })
                }
              />
            ) : null}
          </ClayCard>

          {data.isHost && occurrence.status !== 'cancelled' && occurrence.status !== 'ended' ? (
            <ClayCard style={styles.card}>
              <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                Reschedule This Occurrence Only
              </Text>
              <View style={styles.row2}>
                <ClayInput label="Date" value={dateStr} onChangeText={setDateStr} containerStyle={{ flex: 1 }} />
                <ClayInput label="Time" value={timeStr} onChangeText={setTimeStr} containerStyle={{ flex: 1 }} />
              </View>
              <ClayInput
                label={t('meetings.duration')}
                keyboardType="number-pad"
                value={duration}
                onChangeText={setDuration}
              />
              {error ? (
                <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
              ) : null}
              <ClayButton
                title="Save Occurrence Changes"
                loading={updateMutation.isPending}
                onPress={() => {
                  setError(null);
                  updateMutation.mutate();
                }}
              />
              <ClayButton
                title={t('meetings.cancelOccurrence')}
                variant="danger"
                loading={cancelMutation.isPending}
                onPress={() =>
                  Alert.alert(
                    'Cancel This Occurrence',
                    'Other scheduled occurrences in this series will stay active.',
                    [
                      { text: t('common.cancel'), style: 'cancel' },
                      { text: 'Cancel Occurrence', style: 'destructive', onPress: () => cancelMutation.mutate() },
                    ],
                  )
                }
              />
            </ClayCard>
          ) : null}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
    gap: 14,
  },
  card: {
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    gap: 8,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
});
