import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  BackHandler,
  DeviceEventEmitter,
  Modal,
  NativeEventEmitter,
  NativeModules,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { buildMeetingShareUrl } from '@/utils/deepLink';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { logger } from '@/utils/logger';

type Props = StackScreenProps<RootStackParamList, 'ActiveConference'>;

export function ActiveConferenceScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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
  const screenShareLifecycle = useMeetingStore(state => state.screenShareLifecycle);
  const screenShareError = useMeetingStore(state => state.screenShareError);
  const pipLifecycle = useMeetingStore(state => state.pipLifecycle);
  const pipError = useMeetingStore(state => state.pipError);
  const setMeetingLifecycle = useMeetingStore(state => state.setMeetingLifecycle);
  const setScreenShareState = useMeetingStore(state => state.setScreenShareState);
  const setPipState = useMeetingStore(state => state.setPipState);
  const setAppLifecycle = useMeetingStore(state => state.setAppLifecycle);
  const clearActiveMeeting = useMeetingStore(state => state.clearActiveMeeting);

  const captionsDefault = usePreferencesStore(state => state.captionsEnabledDefault);
  const captionLanguage = usePreferencesStore(state => state.captionLanguage);
  const autoPipEnabled = usePreferencesStore(state => state.autoPipEnabled);

  const isHost = role === 'owner' || role === 'moderator';
  const [leaveModalVisible, setLeaveModalVisible] = useState(false);
  const [endingAll, setEndingAll] = useState(false);
  const [joinedAt, setJoinedAt] = useState<number | null>(null);
  const [participantCount, setParticipantCount] = useState(1);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [liveAudioMuted, setLiveAudioMuted] = useState(audioMuted);
  const chromeOpacity = useRef(new Animated.Value(1)).current;
  const peakParticipantsRef = useRef(1);
  const closedHandledRef = useRef(false);
  const isInPipMode = pipLifecycle === 'active';

  const { roomId, jitsiRoomName } = route.params;

  useEffect(() => {
    setMeetingLifecycle('connecting');
    setPipState(autoPipEnabled ? 'available' : 'disabled', null);
  }, [autoPipEnabled, setMeetingLifecycle, setPipState]);

  useEffect(() => {
    if (!isConnected && joinedAt) {
      setMeetingLifecycle('reconnecting');
    } else if (isConnected && joinedAt) {
      setMeetingLifecycle('connected');
    }
  }, [isConnected, joinedAt, setMeetingLifecycle]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        setAppLifecycle('foreground');
      } else if (nextState === 'inactive') {
        setAppLifecycle('inactive');
      } else {
        setAppLifecycle('background');
      }
    });
    return () => sub.remove();
  }, [setAppLifecycle]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const modeSub = DeviceEventEmitter.addListener(
      'onPictureInPictureModeChanged',
      (evt?: { isInPictureInPictureMode?: boolean }) => {
        const entering = Boolean(evt?.isInPictureInPictureMode);
        setPipState(entering ? 'active' : autoPipEnabled ? 'available' : 'disabled', null);
      },
    );

    const actionSub = DeviceEventEmitter.addListener(
      'onPictureInPictureAction',
      (evt?: { action?: string }) => {
        if (evt?.action === 'toggleAudio') {
          const nextMuted = !liveAudioMuted;
          setLiveAudioMuted(nextMuted);
          jitsiRef.current?.setAudioMuted?.(nextMuted);
          NativeModules.PictureInPicture?.setAudioMutedState?.(nextMuted);
        } else if (evt?.action === 'hangup') {
          try {
            jitsiRef.current?.close();
          } catch {
            // Ignore if already closed
          }
        }
      },
    );

    return () => {
      modeSub.remove();
      actionSub.remove();
    };
  }, [autoPipEnabled, liveAudioMuted, setPipState]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !NativeModules.RNPipEventEmitter) {
      return;
    }

    const emitter = new NativeEventEmitter(NativeModules.RNPipEventEmitter);
    const eventName =
      NativeModules.RNPipEventEmitter.PIP_STATE_CHANGED ||
      'org.jitsi.meet:features/pip#stateChanged';

    const sub = emitter.addListener(
      eventName,
      (evt?: { state?: string; error?: string }) => {
        if (evt?.state === 'active') {
          setPipState('active', null);
        } else if (evt?.state === 'failed') {
          setPipState(
            autoPipEnabled ? 'available' : 'disabled',
            evt.error || 'Picture-in-Picture could not start.',
          );
        } else if (evt?.state === 'exiting') {
          setPipState(autoPipEnabled ? 'available' : 'disabled', null);
        }
      },
    );

    return () => sub.remove();
  }, [autoPipEnabled, setPipState]);

  useEffect(() => {
    Animated.timing(chromeOpacity, {
      toValue: chromeVisible ? 1 : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [chromeOpacity, chromeVisible]);

  // Fallback 5-second auto-hide timer for host overlay pill on mount/show
  useEffect(() => {
    if (!chromeVisible) {
      return;
    }
    const timer = setTimeout(() => {
      setChromeVisible(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, [chromeVisible]);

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

  const faceonnBarColors = useMemo(
    () => ({
      mode: theme.mode,
      isAmoled: theme.isAmoled,
      primary: theme.colors.primary,
      background: theme.isAmoled ? '#000000' : theme.mode === 'dark' ? '#070D1D' : '#0B1325',
      surface: theme.isAmoled
        ? '#09090D'
        : theme.mode === 'dark'
          ? 'rgba(15, 23, 42, 0.92)'
          : 'rgba(255, 255, 255, 0.94)',
      barBg: theme.isAmoled
        ? 'rgba(12, 12, 16, 0.78)'
        : 'rgba(18, 18, 22, 0.74)',
      pillBg: 'rgba(255, 255, 255, 0.14)',
      border: 'rgba(255, 255, 255, 0.10)',
      textPrimary: '#FFFFFF',
      textSecondary: theme.colors.textSecondary,
      danger: theme.colors.danger,
      actionSoft: theme.colors.actionSoft,
      roomId: activeMeeting?.roomId || roomId,
      meetingTitle: activeMeeting?.title || (user?.name ? `${user.name}'s Meeting` : 'Faceonn Meeting'),
      passcode: (activeMeeting as { passcode?: string } | null)?.passcode || (activeMeeting?.hasPasscode ? 'Protected' : 'None'),
      hostName: user?.name || guestDisplayName || 'Host',
      meetingUrl: buildMeetingShareUrl(activeMeeting?.roomId || roomId),
      autoPipEnabled,
    }),
    [activeMeeting, autoPipEnabled, guestDisplayName, roomId, theme, user],
  );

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
      toolbarConfig: {
        alwaysVisible: false,
        initialTimeout: 5000,
        timeout: 5000,
        backgroundColor: faceonnBarColors.barBg,
      },
      faceonnTheme: faceonnBarColors,
      logging: {
        defaultLogLevel: 'warn',
        loggers: {
          'xmpp:StropheErrorHandler': 'off',
          'xmpp:strophe.jingle': 'error',
        },
      },
      transcription: {
        enabled: true,
        autoCaptionOnRecord: false,
        useAppLanguage: true,
        preferredLanguage: captionLanguage === 'original' ? undefined : captionLanguage,
      },
      deeplinking: { disabled: true },
      disableInviteFunctions: false,
    };
  }, [activeMeeting, audioMuted, captionLanguage, faceonnBarColors, isHost, videoMuted]);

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
      'pip.enabled': autoPipEnabled,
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
  }, [activeMeeting, autoPipEnabled, isHost]);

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
    <View style={[styles.root, { backgroundColor: faceonnBarColors.background }]}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={faceonnBarColors.background}
      />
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
            setMeetingLifecycle('connected');
            setChromeVisible(true);
            if (isHost && activeMeeting && user) {
              meetingService.recordHostJoined(activeMeeting.id, activeSession?.id).catch(() => {});
            }
            if (captionsDefault) {
              logger.info('ActiveConference', 'User prefers captions enabled by default');
            }
          },
          onAudioMutedChanged: (muted: boolean) => {
            const nextMuted = Boolean(muted);
            setLiveAudioMuted(nextMuted);
            NativeModules.PictureInPicture?.setAudioMutedState?.(nextMuted);
          },
          onScreenShareToggled: ({ sharing }: { sharing: boolean }) => {
            setScreenShareState(sharing ? 'active' : 'idle', null);
          },
          onScreenShareStateChanged: ({
            state: nextState,
            error: nextErr,
          }: {
            state: 'idle' | 'permission_requested' | 'starting' | 'active' | 'stopping' | 'failed';
            error?: string | null;
          }) => {
            setScreenShareState(nextState, nextErr ?? null);
          },
          onPipStateChanged: ({
            state: nextPip,
            error: nextErr,
          }: {
            state: 'unsupported' | 'disabled' | 'available' | 'entering' | 'active' | 'exiting';
            error?: string | null;
          }) => {
            setPipState(nextPip, nextErr ?? null);
          },
          onToolboxVisibilityChanged: ({ visible }: { visible: boolean }) => {
            setChromeVisible(Boolean(visible));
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

      {!isInPipMode && !isConnected ? (
        <View
          style={[
            styles.reconnectPill,
            {
              top: Math.max(insets.top, 16) + 64,
              backgroundColor: theme.colors.danger,
            },
          ]}>
          <WifiOff size={14} color="#FFFFFF" />
          <Text style={styles.pillText}>{t('conference.reconnecting')}</Text>
        </View>
      ) : null}

      {!isInPipMode && (screenShareError || pipError) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss notice"
          onPress={() => {
            if (screenShareError) setScreenShareState(screenShareLifecycle, null);
            if (pipError) setPipState(pipLifecycle, null);
          }}
          style={[
            styles.noticeBanner,
            {
              top: Math.max(insets.top, 16) + 64,
              backgroundColor: faceonnBarColors.barBg,
              borderColor: faceonnBarColors.border,
            },
          ]}>
          <Text style={styles.pillText}>{screenShareError || pipError}</Text>
        </Pressable>
      ) : null}

      {isHost && !isInPipMode ? (
        <Animated.View
          pointerEvents={chromeVisible ? 'auto' : 'none'}
          style={[
            styles.hostBadgeWrap,
            {
              top: Math.max(insets.top, 16) + 66,
              opacity: chromeOpacity,
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Host leave or end options"
            testID="conference-host-badge"
            onPress={() => setLeaveModalVisible(true)}
            style={[
              styles.hostBadgeBtn,
              {
                backgroundColor: faceonnBarColors.barBg,
                borderColor: faceonnBarColors.border,
              },
            ]}>
            <Shield size={14} color={theme.colors.primary} />
            <Text style={[styles.hostBadgeText, { color: '#FFFFFF' }]}>
              Host • {participantCount}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}

      <Modal
        visible={leaveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLeaveModalVisible(false)}>
        <View style={styles.endOverlayBackdrop}>
          <Pressable
            accessibilityLabel={t('common.cancel')}
            onPress={() => setLeaveModalVisible(false)}
            style={styles.flexSpacer}
          />
          <View
            style={[
              styles.endActionsStack,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}>
            {!isInPipMode && (screenShareError || pipError) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss notice"
          onPress={() => {
            if (screenShareError) setScreenShareState(screenShareLifecycle, null);
            if (pipError) setPipState(pipLifecycle, null);
          }}
          style={[
            styles.noticeBanner,
            {
              top: Math.max(insets.top, 16) + 64,
              backgroundColor: faceonnBarColors.barBg,
              borderColor: faceonnBarColors.border,
            },
          ]}>
          <Text style={styles.pillText}>{screenShareError || pipError}</Text>
        </Pressable>
      ) : null}

      {isHost && !isInPipMode ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  activeMeeting?.meetingType === 'recurring'
                    ? t('meetings.endOccurrence')
                    : 'End meeting for all'
                }
                disabled={endingAll}
                onPress={handleEndOccurrenceForAll}
                style={({ pressed }) => [
                  styles.endActionBtn,
                  styles.endForAllBtn,
                  pressed && styles.endPressed,
                ]}>
                <Text style={styles.endForAllText}>
                  {activeMeeting?.meetingType === 'recurring'
                    ? t('meetings.endOccurrence')
                    : 'End meeting for all'}
                </Text>
              </Pressable>
            ) : null}

            {isHost && activeMeeting?.meetingType === 'recurring' ? (
              <Pressable
                accessibilityRole="button"
                disabled={endingAll}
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
                style={({ pressed }) => [
                  styles.endActionBtn,
                  styles.secondaryGlassBtn,
                  pressed && styles.endPressed,
                ]}>
                <Text style={styles.leaveActionText}>{t('meetings.endSeries')}</Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={handleLeaveSelf}
              style={({ pressed }) => [
                styles.endActionBtn,
                styles.secondaryGlassBtn,
                pressed && styles.endPressed,
              ]}>
              <Text style={styles.leaveActionText}>Leave meeting</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setLeaveModalVisible(false)}
              style={({ pressed }) => [
                styles.endActionBtn,
                styles.secondaryGlassBtn,
                pressed && styles.endPressed,
              ]}>
              <Text style={styles.cancelActionText}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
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
  hostBadgeWrap: {
    position: 'absolute',
    end: 14,
  },
  noticeBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    zIndex: 30,
  },
  hostBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  hostBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  endOverlayBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 18, 22, 0.78)',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
  },
  flexSpacer: {
    flex: 1,
  },
  endActionsStack: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    gap: 10,
  },
  endActionBtn: {
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endForAllBtn: {
    backgroundColor: '#E11D48',
  },
  secondaryGlassBtn: {
    backgroundColor: 'rgba(62, 62, 68, 0.88)',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  endForAllText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
  leaveActionText: {
    color: '#FB7185',
    fontSize: 17,
    fontWeight: '500',
  },
  cancelActionText: {
    color: '#38BDF8',
    fontSize: 17,
    fontWeight: '600',
  },
  endPressed: {
    opacity: 0.84,
  },
});
