import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mediaDevices, MediaStream, RTCView } from 'react-native-webrtc';
import {
  ArrowRight,
  Bluetooth,
  Check,
  Mic,
  MicOff,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Video,
  VideoOff,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ensureMeetingMediaPermissions } from '@/services/permissionsService';
import { useAuthStore } from '@/store/useAuthStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useMeetingStore } from '@/store/useMeetingStore';
import {
  AudioOutputPreference,
  usePreferencesStore,
  VideoQualityPreference,
} from '@/store/usePreferencesStore';
import { Avatar } from '@/components/ui/Avatar';
import { ClayInput } from '@/components/ui/ClayInput';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'Prejoin'>;

const AUDIO_ORDER: AudioOutputPreference[] = ['auto', 'speaker', 'earpiece', 'bluetooth'];
const VIDEO_QUALITIES: VideoQualityPreference[] = ['auto', 'hd', 'sd', 'low'];

const AUDIO_LABELS: Record<AudioOutputPreference, string> = {
  auto: 'Auto',
  speaker: 'Speaker',
  earpiece: 'Earpiece',
  bluetooth: 'Bluetooth',
};

const QUALITY_LABELS: Record<VideoQualityPreference, string> = {
  auto: 'Auto',
  hd: 'HD 720p',
  sd: 'SD 480p',
  low: 'Data Saver',
};

function formatRoomId(raw?: string | null): string {
  if (!raw) return '—';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && raw === digits) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  if (digits.length === 9 && raw === digits) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return raw;
}

export function PrejoinScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const isConnected = useDeviceStore(state => state.isConnected);

  const activeMeeting = useMeetingStore(state => state.activeMeeting);
  const activeSession = useMeetingStore(state => state.activeSession);
  const role = useMeetingStore(state => state.role);
  const isGuest = useMeetingStore(state => state.isGuest);
  const guestDisplayName = useMeetingStore(state => state.guestDisplayName);
  const audioMuted = useMeetingStore(state => state.prejoinAudioMuted);
  const videoMuted = useMeetingStore(state => state.prejoinVideoMuted);
  const frontCamera = useMeetingStore(state => state.prejoinFrontCamera);
  const setPrejoinMediaState = useMeetingStore(state => state.setPrejoinMediaState);
  const setActiveJoinResult = useMeetingStore(state => state.setActiveJoinResult);

  const preferredAudioOutput = usePreferencesStore(state => state.preferredAudioOutput);
  const setPreferredAudioOutput = usePreferencesStore(state => state.setPreferredAudioOutput);
  const mirrorVideo = usePreferencesStore(state => state.mirrorVideo);
  const setMirrorVideo = usePreferencesStore(state => state.setMirrorVideo);
  const videoQuality = usePreferencesStore(state => state.videoQuality);
  const setVideoQuality = usePreferencesStore(state => state.setVideoQuality);
  const blurBackground = usePreferencesStore(state => state.blurBackground);
  const setBlurBackground = usePreferencesStore(state => state.setBlurBackground);
  const alwaysShowPreview = usePreferencesStore(state => state.alwaysShowPreview);
  const setAlwaysShowPreview = usePreferencesStore(state => state.setAlwaysShowPreview);

  const [displayName, setDisplayName] = useState(
    user?.name || guestDisplayName || user?.email || 'Faceonn User',
  );
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [permissionsReady, setPermissionsReady] = useState(false);
  const [activeDockMenu, setActiveDockMenu] = useState<'audio' | 'video' | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopPreviewStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });
      streamRef.current = null;
      setStream(null);
    }
  };

  useEffect(() => {
    let active = true;
    const initPreview = async () => {
      const perm = await ensureMeetingMediaPermissions();
      if (!active) return;

      if (!perm.granted) {
        const missing = [...perm.blocked, ...perm.denied];
        navigation.replace('DevicePermissionError', {
          missingPermissions: missing.length > 0 ? missing : ['camera', 'microphone'],
        });
        return;
      }

      setPermissionsReady(true);
      if (!videoMuted) {
        try {
          const mediaStream = await mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: frontCamera ? 'user' : 'environment',
              width: 1280,
              height: 720,
              frameRate: 24,
            },
          });
          if (!active) {
            mediaStream.getTracks().forEach(tr => tr.stop());
            return;
          }
          streamRef.current = mediaStream;
          setStream(mediaStream);
        } catch {
          // Camera unavailable (e.g., simulator) — allow joining gracefully
        }
      }
    };

    initPreview();
    return () => {
      active = false;
      stopPreviewStream();
    };
  }, [frontCamera, navigation, videoMuted]);

  const handleClose = () => {
    stopPreviewStream();
    navigation.goBack();
  };

  const handleToggleCamera = () => {
    const nextMuted = !videoMuted;
    if (nextMuted) {
      stopPreviewStream();
    }
    setPrejoinMediaState({ videoMuted: nextMuted });
  };

  const handleFlipCamera = () => {
    stopPreviewStream();
    setPrejoinMediaState({ frontCamera: !frontCamera });
  };

  const handleJoin = () => {
    // Release preview camera BEFORE mounting JitsiMeeting so WebRTC acquires the hardware cleanly
    stopPreviewStream();

    if (activeMeeting && activeSession) {
      if (isGuest) {
        useMeetingStore.setState({ guestDisplayName: displayName.trim() || guestDisplayName });
      }
      navigation.replace('ActiveConference', {
        roomId: activeMeeting.roomId,
        jitsiRoomName: activeSession.jitsiRoomName,
      });
    } else {
      void setActiveJoinResult;
      navigation.goBack();
    }
  };

  const isHost = role === 'owner' || role === 'moderator';
  const roomIdDisplay = formatRoomId(activeMeeting?.roomId ?? route.params.roomId);
  const meetingTitle =
    activeMeeting?.title ||
    (user?.name ? `${user.name}'s Meeting` : 'Faceonn Meeting');

  const canvasBg = theme.isAmoled
    ? '#000000'
    : theme.mode === 'dark'
      ? '#070D1D'
      : theme.colors.background;
  const topBtnBg = theme.isAmoled
    ? '#111116'
    : theme.mode === 'dark'
      ? 'rgba(255,255,255,0.08)'
      : theme.colors.surface;
  const panelBg = theme.isAmoled
    ? '#09090D'
    : theme.mode === 'dark'
      ? '#0F172A'
      : theme.colors.surface;
  const headerPrimaryText = theme.mode === 'light' ? '#0C1B44' : '#FFFFFF';
  const headerMutedText = theme.mode === 'light' ? '#64748B' : '#94A3B8';

  const statusText = videoMuted
    ? 'Camera Preview • Off'
    : `Camera Preview • ${frontCamera ? 'Front Camera' : 'Rear Camera'}`;

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeRoot, { backgroundColor: canvasBg }]}>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={canvasBg}
      />
      <OfflineBanner />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            testID="prejoin-close-btn"
            onPress={handleClose}
            style={({ pressed }) => [
              styles.headerCircleBtn,
              { backgroundColor: topBtnBg, borderColor: theme.colors.border },
              pressed && styles.pressed,
            ]}>
            <X size={20} color={headerPrimaryText} />
          </Pressable>

          <View style={styles.headerBrand}>
            <Image
              source={require('@/assets/images/faceonn-mark.png')}
              style={styles.brandMark}
              resizeMode="contain"
            />
            <Text style={[styles.brandStrong, { color: headerPrimaryText }]}>
              {t('common.appName')}
            </Text>
            <Text style={[styles.brandSub, { color: headerMutedText }]}>Preview</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Video settings"
            testID="prejoin-settings-btn"
            onPress={() => navigation.navigate('VideoSettings')}
            style={({ pressed }) => [
              styles.headerCircleBtn,
              { backgroundColor: topBtnBg, borderColor: theme.colors.border },
              pressed && styles.pressed,
            ]}>
            <Settings size={20} color={headerPrimaryText} />
          </Pressable>
        </View>

        <View style={styles.body}>
          {/* Big Hero Camera Preview */}
          <View
            testID="prejoin-camera-hero"
            style={[
              styles.cameraHero,
              {
                borderColor: theme.isAmoled
                  ? 'rgba(255,255,255,0.16)'
                  : theme.mode === 'dark'
                    ? 'rgba(148,163,184,0.22)'
                    : theme.colors.border,
                backgroundColor: theme.isAmoled ? '#050508' : '#0B1325',
              },
              !theme.isAmoled && theme.shadows.clayCard,
            ]}>
            {permissionsReady && stream && !videoMuted ? (
              <RTCView
                streamURL={stream.toURL()}
                style={StyleSheet.absoluteFill}
                objectFit="cover"
                mirror={frontCamera && mirrorVideo}
              />
            ) : (
              <View style={styles.cameraOffOverlay}>
                <Avatar
                  name={displayName}
                  email={user?.email}
                  avatarUrl={user?.avatarUrl}
                  size={84}
                />
                <View style={styles.cameraOffBadgeRow}>
                  <VideoOff size={16} color="#CBD5E1" />
                  <Text style={styles.cameraOffLabel}>
                    {videoMuted ? t('prejoin.cameraOff') : 'Camera preview unavailable'}
                  </Text>
                </View>
                {videoMuted ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleToggleCamera}
                    style={({ pressed }) => [
                      styles.turnOnCamPill,
                      { backgroundColor: theme.colors.primary },
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.turnOnCamText}>Turn Camera On</Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            {/* Top-left floating camera status badge */}
            <View style={styles.topOverlayRow} pointerEvents="none">
              <View style={styles.statusPill}>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: videoMuted ? '#94A3B8' : '#22C55E' },
                  ]}
                />
                <Text numberOfLines={1} style={styles.statusPillText}>
                  {statusText}
                </Text>
              </View>
              {blurBackground && !videoMuted ? (
                <View style={[styles.statusPill, styles.blurActiveBadge]}>
                  <Sparkles size={12} color="#93C5FD" />
                  <Text style={styles.statusPillText}>Blur On</Text>
                </View>
              ) : null}
            </View>

            {/* Bottom floating frosted camera control dock + inline A/V popovers */}
            <View style={styles.dockWrap}>
              {activeDockMenu === 'audio' ? (
                <View testID="prejoin-audio-popover" style={styles.dockPopover}>
                  <View style={styles.popoverHeader}>
                    <Text style={styles.popoverTitle}>Audio Input & Output</Text>
                    <Pressable
                      hitSlop={8}
                      onPress={() => setActiveDockMenu(null)}>
                      <X size={15} color="#CBD5E1" />
                    </Pressable>
                  </View>
                  <View style={styles.popoverPillsRow}>
                    <Pressable
                      testID="prejoin-popover-mic-toggle"
                      onPress={() => setPrejoinMediaState({ audioMuted: !audioMuted })}
                      style={[
                        styles.popoverChip,
                        !audioMuted ? styles.popoverChipActive : styles.popoverChipDanger,
                      ]}>
                      {audioMuted ? (
                        <MicOff size={13} color="#FFFFFF" />
                      ) : (
                        <Mic size={13} color="#FFFFFF" />
                      )}
                      <Text style={styles.popoverChipText}>
                        {audioMuted ? 'Mic Off' : 'Mic On'}
                      </Text>
                    </Pressable>
                    {AUDIO_ORDER.map(mode => {
                      const selected = preferredAudioOutput === mode;
                      return (
                        <Pressable
                          key={mode}
                          testID={`prejoin-audio-option-${mode}`}
                          onPress={() => setPreferredAudioOutput(mode)}
                          style={[
                            styles.popoverChip,
                            selected && styles.popoverChipActive,
                          ]}>
                          {mode === 'bluetooth' ? (
                            <Bluetooth size={13} color="#FFFFFF" />
                          ) : (
                            <Volume2 size={13} color="#FFFFFF" />
                          )}
                          <Text style={styles.popoverChipText}>{AUDIO_LABELS[mode]}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {activeDockMenu === 'video' ? (
                <View testID="prejoin-video-popover" style={styles.dockPopover}>
                  <View style={styles.popoverHeader}>
                    <Text style={styles.popoverTitle}>Video Input & Effects</Text>
                    <Pressable
                      hitSlop={8}
                      onPress={() => setActiveDockMenu(null)}>
                      <X size={15} color="#CBD5E1" />
                    </Pressable>
                  </View>
                  <View style={styles.popoverPillsRow}>
                    <Pressable
                      testID="prejoin-popover-blur-toggle"
                      onPress={() => setBlurBackground(!blurBackground)}
                      style={[
                        styles.popoverChip,
                        blurBackground && styles.popoverChipActive,
                      ]}>
                      <Sparkles size={13} color="#FFFFFF" />
                      <Text style={styles.popoverChipText}>
                        {blurBackground ? 'Blur On' : 'Blur Off'}
                      </Text>
                    </Pressable>
                    <Pressable
                      testID="prejoin-popover-mirror-toggle"
                      onPress={() => setMirrorVideo(!mirrorVideo)}
                      style={[
                        styles.popoverChip,
                        mirrorVideo && styles.popoverChipActive,
                      ]}>
                      <RefreshCw size={13} color="#FFFFFF" />
                      <Text style={styles.popoverChipText}>
                        {mirrorVideo ? 'Mirror On' : 'Mirror Off'}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.popoverPillsRow}>
                    {VIDEO_QUALITIES.map(q => {
                      const selected = videoQuality === q;
                      return (
                        <Pressable
                          key={q}
                          testID={`prejoin-quality-option-${q}`}
                          onPress={() => setVideoQuality(q)}
                          style={[
                            styles.popoverChip,
                            selected && styles.popoverChipActive,
                          ]}>
                          <Text style={styles.popoverChipText}>{QUALITY_LABELS[q]}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <View testID="prejoin-control-dock" style={styles.controlDock}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={audioMuted ? t('prejoin.micOff') : t('prejoin.micOn')}
                  testID="prejoin-mic-btn"
                  onPress={() => setPrejoinMediaState({ audioMuted: !audioMuted })}
                  style={({ pressed }) => [
                    styles.dockBtn,
                    {
                      backgroundColor: audioMuted
                        ? theme.colors.danger
                        : 'rgba(255,255,255,0.14)',
                      borderColor: audioMuted
                        ? 'transparent'
                        : 'rgba(96, 165, 250, 0.75)',
                      borderWidth: audioMuted ? 0 : 1.5,
                    },
                    pressed && styles.pressed,
                  ]}>
                  {audioMuted ? (
                    <MicOff size={19} color="#FFFFFF" />
                  ) : (
                    <Mic size={19} color="#FFFFFF" />
                  )}
                  {!audioMuted ? (
                    <View
                      style={[
                        styles.micEqualizerDot,
                        { backgroundColor: theme.colors.primary },
                      ]}
                    />
                  ) : null}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={videoMuted ? t('prejoin.cameraOff') : t('prejoin.cameraOn')}
                  testID="prejoin-camera-btn"
                  onPress={handleToggleCamera}
                  style={({ pressed }) => [
                    styles.dockBtn,
                    {
                      backgroundColor: videoMuted
                        ? theme.colors.danger
                        : theme.colors.primary,
                    },
                    pressed && styles.pressed,
                  ]}>
                  {videoMuted ? (
                    <VideoOff size={19} color="#FFFFFF" />
                  ) : (
                    <Video size={19} color="#FFFFFF" />
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Blur background"
                  testID="prejoin-dock-blur-btn"
                  onPress={() => setBlurBackground(!blurBackground)}
                  style={({ pressed }) => [
                    styles.dockBtn,
                    {
                      backgroundColor: blurBackground
                        ? 'rgba(59, 130, 246, 0.35)'
                        : 'rgba(255,255,255,0.12)',
                      borderColor: blurBackground
                        ? 'rgba(147, 197, 253, 0.8)'
                        : 'rgba(255,255,255,0.16)',
                      borderWidth: 1,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <Sparkles size={18} color={blurBackground ? '#93C5FD' : '#FFFFFF'} />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('prejoin.audioOutput')}
                  testID="prejoin-dock-audio-btn"
                  onPress={() =>
                    setActiveDockMenu(prev => (prev === 'audio' ? null : 'audio'))
                  }
                  style={({ pressed }) => [
                    styles.dockBtn,
                    {
                      backgroundColor:
                        activeDockMenu === 'audio'
                          ? 'rgba(59, 130, 246, 0.35)'
                          : 'rgba(255,255,255,0.12)',
                      borderColor:
                        activeDockMenu === 'audio'
                          ? 'rgba(147, 197, 253, 0.8)'
                          : 'rgba(255,255,255,0.16)',
                      borderWidth: 1,
                    },
                    pressed && styles.pressed,
                  ]}>
                  {preferredAudioOutput === 'bluetooth' ? (
                    <Bluetooth size={18} color="#FFFFFF" />
                  ) : (
                    <Volume2 size={18} color="#FFFFFF" />
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('prejoin.flipCamera')}
                  testID="prejoin-flip-btn"
                  onPress={handleFlipCamera}
                  style={({ pressed }) => [
                    styles.dockBtn,
                    {
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      borderColor: 'rgba(255,255,255,0.16)',
                      borderWidth: 1,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <RefreshCw size={18} color="#FFFFFF" />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Video input options"
                  testID="prejoin-dock-video-btn"
                  onPress={() =>
                    setActiveDockMenu(prev => (prev === 'video' ? null : 'video'))
                  }
                  style={({ pressed }) => [
                    styles.dockBtn,
                    {
                      backgroundColor:
                        activeDockMenu === 'video'
                          ? 'rgba(59, 130, 246, 0.35)'
                          : 'rgba(255,255,255,0.12)',
                      borderColor:
                        activeDockMenu === 'video'
                          ? 'rgba(147, 197, 253, 0.8)'
                          : 'rgba(255,255,255,0.16)',
                      borderWidth: 1,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <SlidersHorizontal
                    size={17}
                    color={activeDockMenu === 'video' ? '#93C5FD' : '#FFFFFF'}
                  />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Streamlined Compact Bottom Card */}
          <View
            style={[
              styles.bottomSheet,
              {
                backgroundColor: panelBg,
                borderColor: theme.isAmoled
                  ? 'rgba(255,255,255,0.14)'
                  : theme.mode === 'dark'
                    ? 'rgba(255,255,255,0.09)'
                    : theme.colors.border,
              },
              !theme.isAmoled && theme.shadows.clayCard,
            ]}>
            <View
              style={[
                styles.sheetHandle,
                {
                  backgroundColor:
                    theme.mode === 'light'
                      ? 'rgba(15, 23, 42, 0.16)'
                      : 'rgba(255, 255, 255, 0.22)',
                },
              ]}
            />

            <Text
              numberOfLines={1}
              style={[styles.meetingTitle, { color: theme.colors.textPrimary }]}>
              {meetingTitle}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.meetingMeta, { color: theme.colors.textSecondary }]}>
              Faceonn Meeting • ID: {roomIdDisplay}
            </Text>

            {isGuest ? (
              <ClayInput
                placeholder={t('meetings.displayName')}
                value={displayName}
                onChangeText={setDisplayName}
                containerStyle={styles.guestInput}
              />
            ) : null}

            {!isConnected ? (
              <View style={styles.offlineWarnRow}>
                <WifiOff size={14} color={theme.colors.danger} />
                <Text style={[styles.offlineWarnText, { color: theme.colors.danger }]}>
                  {t('prejoin.networkOffline')}
                </Text>
              </View>
            ) : null}

            {/* Primary CTA Button */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isHost ? 'Start Meeting' : t('prejoin.joinMeeting')}
              testID="prejoin-start-btn"
              disabled={!isConnected}
              onPress={handleJoin}
              style={({ pressed }) => [
                styles.primaryCta,
                {
                  backgroundColor: isConnected
                    ? theme.colors.primary
                    : theme.colors.border,
                },
                !theme.isAmoled && isConnected && theme.shadows.clayButton,
                pressed && isConnected && styles.pressed,
              ]}>
              <View style={styles.ctaSpacer} />
              <View style={styles.ctaCenter}>
                <Video size={19} color="#FFFFFF" />
                <Text style={styles.ctaText}>
                  {isHost ? 'Start Meeting' : t('prejoin.joinMeeting')}
                </Text>
              </View>
              <View style={styles.ctaSpacerRight}>
                <ArrowRight size={18} color="rgba(255,255,255,0.82)" />
              </View>
            </Pressable>

            {/* Always show preview checkbox */}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: alwaysShowPreview }}
              testID="prejoin-always-show-checkbox"
              onPress={() => setAlwaysShowPreview(!alwaysShowPreview)}
              style={styles.checkboxRow}>
              <View
                style={[
                  styles.checkboxBox,
                  {
                    backgroundColor: alwaysShowPreview
                      ? theme.colors.primary
                      : 'transparent',
                    borderColor: alwaysShowPreview
                      ? theme.colors.primary
                      : theme.colors.textMuted,
                  },
                ]}>
                {alwaysShowPreview ? (
                  <Check size={13} color="#FFFFFF" strokeWidth={3} />
                ) : null}
              </View>
              <Text style={[styles.checkboxLabel, { color: theme.colors.textSecondary }]}>
                Always show this preview before joining
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
  },
  headerCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandMark: {
    width: 26,
    height: 20,
  },
  brandStrong: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  brandSub: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  body: {
    flex: 1,
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 12,
  },
  cameraHero: {
    flex: 1,
    minHeight: 420,
    borderRadius: 26,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  cameraOffOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 56,
  },
  cameraOffBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cameraOffLabel: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '500',
  },
  turnOnCamPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  turnOnCamText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  topOverlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 14,
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  blurActiveBadge: {
    gap: 5,
    backgroundColor: 'rgba(30, 58, 138, 0.65)',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusPillText: {
    color: '#F1F5F9',
    fontSize: 12.5,
    fontWeight: '500',
  },
  dockWrap: {
    alignItems: 'center',
    paddingBottom: 14,
    paddingHorizontal: 10,
    gap: 10,
  },
  dockPopover: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  popoverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  popoverTitle: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  popoverPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  popoverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  popoverChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#60A5FA',
  },
  popoverChipDanger: {
    backgroundColor: '#DC2626',
    borderColor: '#F87171',
  },
  popoverChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  controlDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'rgba(20, 24, 38, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  dockBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micEqualizerDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  bottomSheet: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 9,
    paddingBottom: 12,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 8,
  },
  meetingTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  meetingMeta: {
    fontSize: 13,
    marginTop: 2,
    marginBottom: 12,
  },
  guestInput: {
    marginBottom: 10,
  },
  offlineWarnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  offlineWarnText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  primaryCta: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  ctaSpacer: {
    width: 24,
  },
  ctaSpacerRight: {
    width: 24,
    alignItems: 'flex-end',
  },
  ctaCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  checkboxBox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxLabel: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.82,
  },
});
