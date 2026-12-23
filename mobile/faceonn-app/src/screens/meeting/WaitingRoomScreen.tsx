import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { Clock, Lock, PlayCircle, ShieldAlert, User as UserIcon } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService, normalizePublicMeetingInfo } from '@/api/meetingService';
import { normalizeAxiosError } from '@/api/client';
import { PublicMeetingInfo } from '@/api/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useMeetingStore } from '@/store/useMeetingStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { meetingSocketService } from '@/services/meetingSocketService';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'WaitingRoom'>;

export function WaitingRoomScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const { roomId, occurrenceId, passcode: initialPasscode } = route.params;

  const user = useAuthStore(state => state.user);
  const accessToken = useAuthStore(state => state.accessToken);
  const guestDisplayName = usePreferencesStore(state => state.guestDisplayName);
  const setGuestDisplayName = usePreferencesStore(state => state.setGuestDisplayName);
  const setActiveJoinResult = useMeetingStore(state => state.setActiveJoinResult);

  const [info, setInfo] = useState<PublicMeetingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [passcode, setPasscode] = useState(initialPasscode || '');
  const [guestName, setGuestName] = useState(guestDisplayName || '');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enterPrejoinWithJoin = useCallback(
    async (pass?: string) => {
      setJoining(true);
      setError(null);
      try {
        if (user) {
          const result = await meetingService.joinMeeting(roomId, {
            passcode: pass || passcode.trim() || undefined,
            allowHostAutoStart: false,
            occurrenceId,
          });
          setActiveJoinResult(result, { isGuest: false });
          navigation.replace('Prejoin', { roomId: result.meeting.roomId, occurrenceId: result.occurrence.id });
          return;
        }

        if (!guestName.trim()) {
          setError('Please enter your display name to join as a guest.');
          setJoining(false);
          return;
        }
        setGuestDisplayName(guestName.trim());
        const result = await meetingService.guestJoin(roomId, {
          displayName: guestName.trim(),
          passcode: pass || passcode.trim() || undefined,
        });
        setActiveJoinResult(result, { isGuest: true, guestDisplayName: guestName.trim() });
        navigation.replace('Prejoin', { roomId: result.meeting.roomId, occurrenceId: result.occurrence.id });
      } catch (err) {
        const normalized = normalizeAxiosError(err);
        setError(normalized.message);
      } finally {
        setJoining(false);
      }
    },
    [guestName, navigation, occurrenceId, passcode, roomId, setActiveJoinResult, setGuestDisplayName, user],
  );

  const loadInfo = useCallback(async () => {
    try {
      setError(null);
      const rawData = await meetingService.getPublicInfo(roomId);
      const data = normalizePublicMeetingInfo(rawData);
      setInfo(data);
      setCountdown(data.countdownSeconds ?? null);

      // Automatically advance authenticated participants when meeting is active and authorized
      if (
        data.status === 'active' &&
        user &&
        (!data.requiresPasscode || Boolean(initialPasscode))
      ) {
        await enterPrejoinWithJoin(initialPasscode);
      }
    } catch (err) {
      setError(normalizeAxiosError(err).message);
    } finally {
      setLoading(false);
    }
  }, [enterPrejoinWithJoin, initialPasscode, roomId, user]);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  // Poll every 5s + Socket.IO while waiting for host
  const infoStatus = info?.status;
  useEffect(() => {
    if (infoStatus !== 'waiting_for_host') {
      return;
    }

    const timer = setInterval(() => {
      loadInfo();
    }, 5000);

    const unsubscribeSocket = meetingSocketService.connectAndSubscribe(roomId, accessToken, {
      onHostJoined: () => loadInfo(),
      onStarted: () => loadInfo(),
      onCancelled: () => loadInfo(),
      onEnded: () => loadInfo(),
    });

    return () => {
      clearInterval(timer);
      unsubscribeSocket();
    };
  }, [accessToken, infoStatus, loadInfo, roomId]);

  // Live 1s countdown tick
  useEffect(() => {
    if (countdown === null || countdown <= 0) {
      return;
    }
    const id = setInterval(() => {
      setCountdown(prev => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [countdown]);

  const handleHostStart = async () => {
    const targetMeetingId = info?.meetingId ?? info?.id;
    if (!targetMeetingId) return;
    setJoining(true);
    setError(null);
    try {
      const targetOccurrenceId =
        occurrenceId ?? info?.activeOccurrence?.id ?? info?.nextOccurrence?.id;
      const result = await meetingService.startMeeting(targetMeetingId, targetOccurrenceId);
      setActiveJoinResult(result, { isGuest: false });
      navigation.replace('Prejoin', { roomId: result.meeting.roomId, occurrenceId: result.occurrence.id });
    } catch (err) {
      setError(normalizeAxiosError(err).message);
    } finally {
      setJoining(false);
    }
  };

  const formatCountdown = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
    return `${mins}m ${rem}s`;
  };

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title="Meeting Lobby" onBack={() => navigation.goBack()} />}>
      {loading ? (
        <ClayCard elevated style={styles.centerCard}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[theme.typography.body, { color: theme.colors.textSecondary, marginTop: 14 }]}>
            Validating meeting access...
          </Text>
        </ClayCard>
      ) : !info ? (
        <ClayCard elevated style={styles.centerCard}>
          <ShieldAlert size={36} color={theme.colors.danger} />
          <Text style={[theme.typography.h2, { color: theme.colors.textPrimary, marginTop: 12 }]}>
            Unable to Load Meeting
          </Text>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary, textAlign: 'center' }]}>
            {error || 'Check your connection and try again.'}
          </Text>
          <ClayButton title={t('common.retry')} onPress={loadInfo} style={{ marginTop: 16 }} />
        </ClayCard>
      ) : (
        <ClayCard elevated style={styles.card}>
          <View style={styles.badges}>
            <Badge label={info.roomId} tone="primary" />
            <Badge
              label={info.status.replace(/_/g, ' ').toUpperCase()}
              tone={
                info.status === 'active'
                  ? 'success'
                  : info.status === 'waiting_for_host'
                    ? 'warning'
                    : 'danger'
              }
            />
          </View>

          <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
            {info.title || 'Faceonn Meeting'}
          </Text>

          {info.hostName ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
              Hosted by {info.hostName}
            </Text>
          ) : null}

          {info.scheduledAt ? (
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              {dayjs(info.scheduledAt).format('ddd, MMM D, YYYY • h:mm A')}
            </Text>
          ) : null}

          {/* Host Pre-Start */}
          {info.isHost && (info.status === 'waiting_for_host' || info.status === 'active') ? (
            <View style={styles.stateBlock}>
              <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                {t('prejoin.hostPreStartTitle')}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                {t('prejoin.hostPreStartDesc')}
              </Text>
              <ClayButton
                title={info.status === 'active' ? 'Enter as Host' : 'Start Meeting'}
                size="lg"
                loading={joining}
                icon={<PlayCircle size={18} color="#FFFFFF" />}
                onPress={handleHostStart}
              />
            </View>
          ) : null}

          {/* Auth Required */}
          {info.status === 'active' && !user && info.requiresAuthentication ? (
            <View style={styles.stateBlock}>
              <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                {t('prejoin.authRequiredTitle')}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                {t('prejoin.authRequiredDesc')}
              </Text>
              <ClayButton
                title={t('welcome.signIn')}
                onPress={() => navigation.navigate('Login')}
              />
            </View>
          ) : null}

          {/* Waiting for Host (Non-Host) */}
          {info.status === 'waiting_for_host' && !info.isHost ? (
            <View style={styles.stateBlock}>
              <View style={[styles.waitingBox, { backgroundColor: theme.colors.warningSoft }]}>
                <Clock size={24} color={theme.colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                    {t('prejoin.waitingForHostTitle')}
                  </Text>
                  <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                    {t('prejoin.waitingForHostDesc')}
                  </Text>
                </View>
              </View>
              {countdown !== null && countdown > 0 ? (
                <Text style={[theme.typography.h3, { color: theme.colors.primary, textAlign: 'center' }]}>
                  Starts in {formatCountdown(countdown)}
                </Text>
              ) : null}
              <ClayButton title="Check Again" variant="outline" onPress={loadInfo} />
            </View>
          ) : null}

          {/* Active: Guest Join or Passcode */}
          {info.status === 'active' &&
          !info.isHost &&
          ((!user && !info.requiresAuthentication) || (user && info.requiresPasscode)) ? (
            <View style={styles.stateBlock}>
              {!user ? (
                <ClayInput
                  label={t('meetings.displayName')}
                  placeholder="Enter your name"
                  value={guestName}
                  onChangeText={setGuestName}
                  leftIcon={<UserIcon size={18} color={theme.colors.textMuted} />}
                />
              ) : null}
              {info.requiresPasscode ? (
                <ClayInput
                  label={t('prejoin.passcodeRequiredTitle')}
                  placeholder="Enter meeting passcode"
                  value={passcode}
                  onChangeText={setPasscode}
                  leftIcon={<Lock size={18} color={theme.colors.textMuted} />}
                />
              ) : null}
              <ClayButton
                title="Continue to Prejoin"
                size="lg"
                loading={joining}
                onPress={() => enterPrejoinWithJoin()}
              />
            </View>
          ) : null}

          {/* Terminal states: Ended / Cancelled / Expired / Not Found */}
          {['ended', 'cancelled', 'expired', 'not_found'].includes(info.status) ? (
            <View style={styles.stateBlock}>
              <Text style={[theme.typography.h3, { color: theme.colors.danger }]}>
                {info.status === 'ended'
                  ? t('prejoin.meetingEndedTitle')
                  : info.status === 'cancelled'
                    ? t('prejoin.meetingCancelledTitle')
                    : info.status === 'expired'
                      ? t('prejoin.meetingExpiredTitle')
                      : t('prejoin.meetingNotFoundTitle')}
              </Text>
              <ClayButton title="Go Back" variant="outline" onPress={() => navigation.goBack()} />
            </View>
          ) : null}

          {error ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger, marginTop: 8 }]}>
              {error}
            </Text>
          ) : null}
        </ClayCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  centerCard: {
    marginTop: 28,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  card: {
    marginTop: 18,
    gap: 10,
  },
  badges: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  stateBlock: {
    marginTop: 14,
    gap: 12,
  },
  waitingBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 14,
  },
});
