import React, { useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import {
  ArrowLeft,
  Calendar,
  Copy,
  Edit3,
  Repeat,
  Share2,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { normalizeAxiosError } from '@/api/client';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  meetingMorph,
  Morph,
  ZoomScreenWrapper,
} from '@/components/morph';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'MeetingDetails'>;

export function MeetingDetailsScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();
  const { meetingId } = route.params;
  const [copied, setCopied] = useState(false);
  const scrollOffsetRef = useRef(0);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => meetingService.getMeetingDetails(meetingId),
  });

  const cancelMutation = useMutation({
    mutationFn: (scope: 'occurrence' | 'series') =>
      meetingService.cancelMeeting(meetingId, scope, data?.nextOccurrence?.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meetings'] });
      qc.invalidateQueries({ queryKey: ['meeting', meetingId] });
    },
    onError: err => {
      Alert.alert('Cancellation Failed', normalizeAxiosError(err).message);
    },
  });

  const meeting = data?.meeting;
  const isCancelled = meeting?.status === 'cancelled' || meeting?.seriesStatus === 'cancelled';

  const promptCancel = () => {
    if (!meeting) return;
    if (meeting.meetingType === 'recurring') {
      Alert.alert('Cancel Recurring Meeting', 'Cancel only the next occurrence or the entire series?', [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('meetings.cancelOccurrence'),
          onPress: () => cancelMutation.mutate('occurrence'),
        },
        {
          text: t('meetings.cancelSeries'),
          style: 'destructive',
          onPress: () => cancelMutation.mutate('series'),
        },
      ]);
    } else {
      Alert.alert('Cancel Meeting', 'Are you sure you want to cancel this meeting?', [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: 'Cancel Meeting',
          style: 'destructive',
          onPress: () => cancelMutation.mutate('series'),
        },
      ]);
    }
  };

  const titleMorphId = meetingMorph(meetingId, 'title');
  const metaMorphId = meetingMorph(meetingId, 'meta');

  return (
    <ZoomScreenWrapper
      morphIds={[titleMorphId, metaMorphId]}
      onClose={() => navigation.goBack()}
      scrollOffsetRef={scrollOffsetRef}>
      {({ closeWithMorph }) => (
        <SafeAreaView
          edges={['top', 'left', 'right']}
          style={[styles.root, { backgroundColor: theme.colors.background }]}>
          <StatusBar
            barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
            backgroundColor={theme.colors.background}
          />

          <View style={styles.topBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={closeWithMorph}
              style={({ pressed }) => [
                styles.backBtn,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
                pressed && styles.backPressed,
              ]}>
              <ArrowLeft size={20} color={theme.colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={e => {
              scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
            }}
            contentContainerStyle={[
              styles.scrollContent,
              { maxWidth: theme.sizes.maxContentWidth },
            ]}>
            {isLoading ? (
              <View style={styles.pad}>
                <ClayCard>
                  <Skeleton height={24} width="70%" />
                  <Skeleton height={16} width="50%" style={styles.skeletonGap} />
                </ClayCard>
              </View>
            ) : error || !data || !meeting ? (
              <ClayCard style={styles.pad}>
                <Text style={[theme.typography.body, { color: theme.colors.danger }]}>
                  {error ? normalizeAxiosError(error).message : 'Meeting not found'}
                </Text>
                <ClayButton
                  title={t('common.retry')}
                  size="sm"
                  onPress={() => refetch()}
                  style={styles.retryBtn}
                />
              </ClayCard>
            ) : (
              <View style={styles.pad}>
                <ClayCard elevated style={styles.card}>
                  <View style={styles.badges}>
                    <Badge label={meeting.meetingType.toUpperCase()} tone="primary" />
                    <Badge
                      label={isCancelled ? 'CANCELLED' : meeting.status.toUpperCase()}
                      tone={isCancelled ? 'danger' : meeting.status === 'active' ? 'success' : 'neutral'}
                    />
                  </View>

                  <Morph id={titleMorphId} role="target" style={styles.hug}>
                    <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
                      {meeting.title}
                    </Text>
                  </Morph>

                  {meeting.description ? (
                    <Text style={[theme.typography.body, { color: theme.colors.textSecondary }]}>
                      {meeting.description}
                    </Text>
                  ) : null}

                  <Morph id={metaMorphId} role="target" style={styles.hug}>
                    <View style={styles.metaRow}>
                      <Calendar size={16} color={theme.colors.textMuted} />
                      <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                        {meeting.scheduledAt
                          ? `${dayjs(meeting.scheduledAt).format('ddd, MMM D, YYYY • h:mm A')} (${meeting.timezone})`
                          : `Created ${dayjs(meeting.createdAt).format('MMM D, YYYY • h:mm A')}`}
                      </Text>
                    </View>
                  </Morph>

                  {data.recurrenceSummary ? (
                    <View style={styles.metaRow}>
                      <Repeat size={16} color={theme.colors.primary} />
                      <Text style={[theme.typography.bodySmall, { color: theme.colors.primary }]}>
                        {data.recurrenceSummary}
                      </Text>
                    </View>
                  ) : null}

                  <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                    Meeting ID: {meeting.roomId} • Duration: {meeting.durationMinutes} min
                  </Text>

                  {!isCancelled && meeting.status !== 'ended' ? (
                    <ClayButton
                      title={data.isHost ? 'Start / Enter Meeting' : 'Join Meeting'}
                      size="lg"
                      icon={<Video size={18} color="#FFFFFF" />}
                      onPress={() =>
                        navigation.navigate('WaitingRoom', {
                          roomId: meeting.roomId,
                          occurrenceId: data.nextOccurrence?.id,
                        })
                      }
                    />
                  ) : null}

                  <View style={styles.btnRow}>
                    <ClayButton
                      title={copied ? t('common.copied') : t('common.copy')}
                      variant="secondary"
                      size="sm"
                      style={styles.flexBtn}
                      icon={<Copy size={16} color={theme.colors.primary} />}
                      onPress={() => {
                        Clipboard.setString(data.invitationText);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      }}
                    />
                    <ClayButton
                      title={t('common.share')}
                      variant="outline"
                      size="sm"
                      style={styles.flexBtn}
                      icon={<Share2 size={16} color={theme.colors.textPrimary} />}
                      onPress={() => Share.share({ message: data.invitationText }).catch(() => {})}
                    />
                  </View>

                  <View style={styles.btnRow}>
                    <ClayButton
                      title="Google Calendar"
                      variant="ghost"
                      size="sm"
                      style={styles.flexBtn}
                      onPress={() => Linking.openURL(data.googleCalendarUrl).catch(() => {})}
                    />
                    <ClayButton
                      title="Outlook"
                      variant="ghost"
                      size="sm"
                      style={styles.flexBtn}
                      onPress={() => Linking.openURL(data.outlookCalendarUrl).catch(() => {})}
                    />
                  </View>
                </ClayCard>

                {data.isHost && !isCancelled ? (
                  <ClayCard style={styles.card}>
                    <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                      Host Management
                    </Text>
                    <View style={styles.btnRow}>
                      <ClayButton
                        title={t('common.edit')}
                        variant="outline"
                        size="sm"
                        style={styles.flexBtn}
                        icon={<Edit3 size={16} color={theme.colors.textPrimary} />}
                        onPress={() => navigation.navigate('EditMeeting', { meetingId: meeting.id })}
                      />
                      <ClayButton
                        title="Invite"
                        variant="outline"
                        size="sm"
                        style={styles.flexBtn}
                        icon={<UserPlus size={16} color={theme.colors.textPrimary} />}
                        onPress={() => navigation.navigate('InviteParticipants', { meetingId: meeting.id })}
                      />
                    </View>
                    <ClayButton
                      title="Cancel Meeting"
                      variant="danger"
                      size="sm"
                      loading={cancelMutation.isPending}
                      icon={<Trash2 size={16} color="#FFFFFF" />}
                      onPress={promptCancel}
                    />
                  </ClayCard>
                ) : null}

                {data.occurrences.length > 0 ? (
                  <ClayCard style={styles.card}>
                    <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                      Occurrences ({data.occurrences.length})
                    </Text>
                    {data.occurrences.slice(0, 10).map(occ => (
                      <ClayCard
                        key={occ.id}
                        onPress={() =>
                          navigation.navigate('OccurrenceDetails', {
                            meetingId: meeting.id,
                            occurrenceId: occ.id,
                          })
                        }
                        style={styles.occRow}>
                        <View style={styles.occInner}>
                          <View>
                            <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                              #{occ.occurrenceNumber} • {dayjs(occ.scheduledAt).format('ddd, MMM D • h:mm A')}
                            </Text>
                          </View>
                          <Badge
                            label={occ.status.toUpperCase()}
                            tone={
                              occ.status === 'cancelled'
                                ? 'danger'
                                : occ.status === 'active'
                                  ? 'success'
                                  : 'neutral'
                            }
                          />
                        </View>
                      </ClayCard>
                    ))}
                  </ClayCard>
                ) : null}
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      )}
    </ZoomScreenWrapper>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: {
    opacity: 0.7,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  hug: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  pad: {
    marginTop: 8,
    gap: 14,
  },
  card: {
    gap: 12,
  },
  badges: {
    flexDirection: 'row',
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexBtn: {
    flex: 1,
  },
  occRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  occInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  skeletonGap: {
    marginTop: 10,
  },
  retryBtn: {
    marginTop: 12,
  },
});
