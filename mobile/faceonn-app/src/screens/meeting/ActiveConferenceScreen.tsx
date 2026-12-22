import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { JitsiMeeting, JitsiRefProps } from '@jitsi/react-native-sdk';
import { Shield, WifiOff } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { getEnvConfig } from '@/config/env';
import { meetingService } from '@/api/meetingService';
import { meetingSocketService } from '@/services/meetingSocketService';
import { useAuthStore } from '@/store/useAuthStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useMeetingStore } from '@/store/useMeetingStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { logger } from '@/utils/logger';

type Props = StackScreenProps<RootStackParamList, 'ActiveConference'>;

export function ActiveConferenceScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const env = getEnvConfig();
  const jitsiRef = useRef<JitsiRefProps>(null);

  const user = useAuthStore(state => state.user);
  const accessToken = useAuthStore(state => state.accessToken);
  const isConnected = useDeviceStore(state => state.isConnected);

  const activeMeeting = useMeetingStore(state => state.activeMeeting);
  const activeOccurrence = useMeetingStore(state => state.activeOccurrence);
  const activeSession = useMeetingStore(state => state.activeSession);
  const jitsiToken = useMeetingStore(state => state.jitsiToken);
  const role = useMeetingStore(state => state.role);
  const guestDisplayName = useMeetingStore(state => state.guestDisplayName);
  const audioMuted = useMeetingStore(state => state.prejoinAudioMuted);
  const videoMuted = useMeetingStore(state => state.prejoinVideoMuted);
  const clearActiveMeeting = useMeetingStore(state => state.clearActiveMeeting);

  const captionsDefault = usePreferencesStore(state => state.captionsEnabledDefault);
  const captionLanguage = usePreferencesStore(state => state.captionLanguage);

  const isHost = role === 'owner' || role === 'moderator';
  const [leaveModalVisible, setLeaveModalVisible] = useState(false);
  const [endingAll, setEndingAll] = useState(false);
  const [joinedAt, setJoinedAt] = useState<number | null>(null);
  const [participantCount, setParticipantCount] = useState(1);
  const peakParticipantsRef = useRef(1);
  const closedHandledRef = useRef(false);

  const { roomId, jitsiRoomName } = route.params;

  const finishAndNavigateEnded = useCallback(
    (reason: 'left' | 'ended_by_host' | 'kicked' | 'error' | 'expired') => {
      if (closedHandledRef.current) return;
      closedHandledRef.current = true;

      const durationSeconds = joinedAt ? Math.max(1, Math.round((Date.now() - joinedAt) / 1000)) : 0;
      const title = activeMeeting?.title || 'Faceonn Meeting';
      const canRejoin =
        reason === 'left' &&
        activeMeeting?.status !== 'ended' &&
        activeMeeting?.seriesStatus !== 'cancelled';

      if (isHost && activeMeeting && user) {
        meetingService.recordHostLeft(activeMeeting.id, activeSession?.id).catch(() => {});
      }

      meetingSocketService.disconnect();
      clearActiveMeeting();

      navigation.replace('MeetingEnded', {
        roomId,
        title,
        durationSeconds,
        peakParticipants: peakParticipantsRef.current,
        endedReason: reason,
        canRejoin,
      });
    },
    [activeMeeting, activeSession?.id, clearActiveMeeting, isHost, joinedAt, navigation, roomId, user],
  );

  // Subscribe to backend lifecycle socket so remote end-occurrence/end-series closes conference immediately
  useEffect(() => {
    const unsubscribe = meetingSocketService.connectAndSubscribe(roomId, accessToken, {
      onEnded: () => {
        jitsiRef.current?.close();
        finishAndNavigateEnded('ended_by_host');
      },
      onCancelled: () => {
        jitsiRef.current?.close();
        finishAndNavigateEnded('ended_by_host');
      },
    });
    return () => {
      unsubscribe();
    };
  }, [accessToken, finishAndNavigateEnded, roomId]);

  // Android hardware back confirmation
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setLeaveModalVisible(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  const jitsiConfig = useMemo(() => {
    const allowChat = activeMeeting?.settings?.allowChat !== false;
    const muteOnEntry = Boolean(activeMeeting?.settings?.muteOnEntry);
    const effectiveAudioMuted = isHost ? audioMuted : audioMuted || muteOnEntry;

    return {
      startWithAudioMuted: effectiveAudioMuted,
      startWithVideoMuted: videoMuted,
      disableChat: !allowChat,
      subject: activeMeeting?.title || 'Faceonn Meeting',
      prejoinConfig: { enabled: false },
      transcription: {
        enabled: true,
        autoCaptionOnRecord: false,
        useAppLanguage: true,
        preferredLanguage: captionLanguage === 'original' ? undefined : captionLanguage,
      },
      deeplinking: { disabled: true },
      disableInviteFunctions: false,
    };
  }, [activeMeeting, audioMuted, captionLanguage, isHost, videoMuted]);

  const jitsiFlags = useMemo(() => {
    const allowChat = activeMeeting?.settings?.allowChat !== false;
    const allowScreenShare = activeMeeting?.settings?.allowScreenSharing !== false;
    const allowRecording = Boolean(activeMeeting?.settings?.allowRecording);

    return {
      'prejoinpage.enabled': false,
      'welcomepage.enabled': false,
      'chat.enabled': allowChat,
      'android.screensharing.enabled': allowScreenShare,
      'ios.screensharing.enabled': allowScreenShare,
      'close-captions.enabled': true,
      'pip.enabled': true,
      'call-integration.enabled': Platform.OS === 'ios',
      'recording.enabled': allowRecording,
      'live-streaming.enabled': false,
      'kick-out.enabled': isHost,
      'lobby-mode.enabled': isHost,
      'meeting-name.enabled': true,
      'participants.enabled': true,
      'raise-hand.enabled': true,
      'reactions.enabled': activeMeeting?.settings?.allowReactions !== false,
      'overflow-menu.enabled': true,
      'audio-translation.enabled': true,
      'conference-timer.enabled': true,
      'invite.enabled': false,
    };
  }, [activeMeeting, isHost]);

  const userInfo = useMemo(
    () => ({
      displayName: user?.name || guestDisplayName || user?.email || 'Faceonn Participant',
      email: user?.email || '',
      avatarURL: user?.avatarUrl || '',
    }),
    [guestDisplayName, user],
  );

  const closeGracefullyAndFinish = useCallback(
    (reason: 'left' | 'ended_by_host') => {
      try {
        jitsiRef.current?.close();
      } catch {
        // Ignore if bridge already closed
      }
      setTimeout(() => {
        finishAndNavigateEnded(reason);
      }, 450);
    },
    [finishAndNavigateEnded],
  );

  const handleLeaveSelf = () => {
    setLeaveModalVisible(false);
    closeGracefullyAndFinish('left');
  };

  const handleEndOccurrenceForAll = async () => {
    if (!activeMeeting) return;
    setEndingAll(true);
    try {
      await meetingService.endOccurrence(activeMeeting.id, activeOccurrence?.id);
    } catch (err) {
      logger.warn('ActiveConference', 'Failed to end occurrence on server', {
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setEndingAll(false);
      setLeaveModalVisible(false);
      closeGracefullyAndFinish('ended_by_host');
    }
  };

  const handleEndSeriesForAll = async () => {
    if (!activeMeeting) return;
    setEndingAll(true);
    try {
      await meetingService.endSeries(activeMeeting.id);
    } catch (err) {
      logger.warn('ActiveConference', 'Failed to end series on server', {
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setEndingAll(false);
      setLeaveModalVisible(false);
      closeGracefullyAndFinish('ended_by_host');
    }
  };

  if (!jitsiToken || !jitsiRoomName) {
    return (
      <View style={[styles.fallbackWrap, { backgroundColor: theme.colors.background }]}>
        <ClayCard elevated style={styles.fallbackCard}>
          <Text style={[theme.typography.h2, { color: theme.colors.textPrimary }]}>
            Missing Meeting Authorization
          </Text>
          <ClayButton
            title="Return to Lobby"
            onPress={() => navigation.replace('WaitingRoom', { roomId })}
          />
        </ClayCard>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <JitsiMeeting
        ref={jitsiRef}
        serverURL={env.jitsiServerUrl}
        room={jitsiRoomName}
        token={jitsiToken}
        userInfo={userInfo}
        config={jitsiConfig}
        flags={jitsiFlags}
        style={styles.jitsi}
        eventListeners={{
          onConferenceJoined: () => {
            setJoinedAt(Date.now());
            if (isHost && activeMeeting && user) {
              meetingService.recordHostJoined(activeMeeting.id, activeSession?.id).catch(() => {});
            }
            if (captionsDefault) {
              logger.info('ActiveConference', 'User prefers captions enabled by default');
            }
          },
          onParticipantJoined: () => {
            setParticipantCount(prev => {
              const next = prev + 1;
              if (next > peakParticipantsRef.current) {
                peakParticipantsRef.current = next;
              }
              return next;
            });
          },
          onParticipantLeft: () => {
            setParticipantCount(prev => Math.max(1, prev - 1));
          },
          onConferenceLeft: () => {
            finishAndNavigateEnded('left');
          },
          onReadyToClose: () => {
            finishAndNavigateEnded('left');
          },
        }}
      />

      {!isConnected ? (
        <View style={[styles.reconnectPill, { backgroundColor: theme.colors.danger }]}>
          <WifiOff size={14} color="#FFFFFF" />
          <Text style={styles.pillText}>{t('conference.reconnecting')}</Text>
        </View>
      ) : null}

      {isHost ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Host leave or end options"
          onPress={() => setLeaveModalVisible(true)}
          style={[styles.hostBadgeBtn, { backgroundColor: 'rgba(15, 23, 42, 0.72)' }]}>
          <Shield size={14} color="#A1AAFF" />
          <Text style={styles.hostBadgeText}>Host • {participantCount}</Text>
        </Pressable>
      ) : null}

      <Modal
        visible={leaveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLeaveModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: theme.colors.overlay }]}>
          <ClayCard elevated style={styles.modalCard}>
            <Text style={[theme.typography.h2, { color: theme.colors.textPrimary }]}>
              {t('conference.leaveConfirmTitle')}
            </Text>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
              {isHost
                ? 'Choose whether to leave quietly or end the session for all participants.'
                : 'Leave this meeting? You can rejoin while the session stays active.'}
            </Text>

            <View style={styles.modalActions}>
              <ClayButton title={t('conference.leaveMeeting')} variant="secondary" onPress={handleLeaveSelf} />

              {isHost ? (
                <>
                  <ClayButton
                    title={
                      activeMeeting?.meetingType === 'recurring'
                        ? t('meetings.endOccurrence')
                        : t('conference.endForEveryone')
                    }
                    variant="danger"
                    loading={endingAll}
                    onPress={handleEndOccurrenceForAll}
                  />
                  {activeMeeting?.meetingType === 'recurring' ? (
                    <ClayButton
                      title={t('meetings.endSeries')}
                      variant="danger"
                      loading={endingAll}
                      onPress={() => {
                        Alert.alert(
                          t('meetings.endSeries'),
                          'This will end the live call and cancel all future occurrences.',
                          [
                            { text: t('common.cancel'), style: 'cancel' },
                            {
                              text: t('meetings.endSeries'),
                              style: 'destructive',
                              onPress: handleEndSeriesForAll,
                            },
                          ],
                        );
                      }}
                    />
                  ) : null}
                </>
              ) : null}

              <ClayButton
                title={t('common.cancel')}
                variant="ghost"
                onPress={() => setLeaveModalVisible(false)}
              />
            </View>
          </ClayCard>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  jitsi: {
    flex: 1,
  },
  fallbackWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  fallbackCard: {
    width: '100%',
    maxWidth: 400,
    gap: 16,
  },
  reconnectPill: {
    position: 'absolute',
    top: 52,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  hostBadgeBtn: {
    position: 'absolute',
    top: 52,
    end: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  hostBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    gap: 12,
  },
  modalActions: {
    gap: 10,
    marginTop: 6,
  },
});
