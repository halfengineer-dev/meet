import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { mediaDevices, MediaStream, RTCView } from 'react-native-webrtc';
import {
  Bluetooth,
  Camera,
  CameraOff,
  Mic,
  MicOff,
  RefreshCw,
  Speaker,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ensureMeetingMediaPermissions } from '@/services/permissionsService';
import { useAuthStore } from '@/store/useAuthStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useMeetingStore } from '@/store/useMeetingStore';
import { AudioOutputPreference, usePreferencesStore } from '@/store/usePreferencesStore';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'Prejoin'>;

export function PrejoinScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const isConnected = useDeviceStore(state => state.isConnected);

  const activeMeeting = useMeetingStore(state => state.activeMeeting);
  const activeSession = useMeetingStore(state => state.activeSession);
  const isGuest = useMeetingStore(state => state.isGuest);
  const guestDisplayName = useMeetingStore(state => state.guestDisplayName);
  const audioMuted = useMeetingStore(state => state.prejoinAudioMuted);
  const videoMuted = useMeetingStore(state => state.prejoinVideoMuted);
  const frontCamera = useMeetingStore(state => state.prejoinFrontCamera);
  const setPrejoinMediaState = useMeetingStore(state => state.setPrejoinMediaState);
  const setActiveJoinResult = useMeetingStore(state => state.setActiveJoinResult);

  const preferredAudioOutput = usePreferencesStore(state => state.preferredAudioOutput);
  const setPreferredAudioOutput = usePreferencesStore(state => state.setPreferredAudioOutput);

  const [displayName, setDisplayName] = useState(
    user?.name || guestDisplayName || user?.email || 'Faceonn User',
  );
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [permissionsReady, setPermissionsReady] = useState(false);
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
              width: 640,
              height: 480,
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
          // Camera unavailable (e.g., simulator) — allow joining audio-only gracefully
        }
      }
    };

    initPreview();
    return () => {
      active = false;
      stopPreviewStream();
    };
  }, [frontCamera, navigation, videoMuted]);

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
      setActiveJoinResult;
      navigation.goBack();
    }
  };

  const audioModes: Array<{ key: AudioOutputPreference; label: string }> = [
    { key: 'auto', label: 'Auto' },
    { key: 'speaker', label: 'Speaker' },
    { key: 'earpiece', label: 'Earpiece' },
    { key: 'bluetooth', label: 'Bluetooth' },
  ];

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('prejoin.title')} onBack={() => navigation.goBack()} />}>
      <View style={styles.wrap}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[theme.typography.h2, { color: theme.colors.textPrimary }]}>
              {activeMeeting?.title || 'Faceonn Meeting'}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              ID: {activeMeeting?.roomId || '—'}
            </Text>
          </View>
          <Badge
            label={isConnected ? 'ONLINE' : 'OFFLINE'}
            tone={isConnected ? 'success' : 'danger'}
          />
        </View>

        <View
          style={[
            styles.previewBox,
            { backgroundColor: '#0E1422', borderColor: theme.colors.border, borderRadius: theme.radius.xl },
          ]}>
          {permissionsReady && stream && !videoMuted ? (
            <RTCView
              streamURL={stream.toURL()}
              style={StyleSheet.absoluteFill}
              objectFit="cover"
              mirror={frontCamera}
            />
          ) : (
            <View style={styles.cameraOffPlaceholder}>
              <CameraOff size={40} color="#94A3B8" />
              <Text style={[theme.typography.bodySmall, { color: '#CBD5E1', marginTop: 10 }]}>
                {videoMuted ? t('prejoin.cameraOff') : 'Camera preview unavailable'}
              </Text>
            </View>
          )}

          <View style={styles.previewControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={audioMuted ? t('prejoin.micOff') : t('prejoin.micOn')}
              onPress={() => setPrejoinMediaState({ audioMuted: !audioMuted })}
              style={[
                styles.circleBtn,
                { backgroundColor: audioMuted ? theme.colors.danger : 'rgba(15,23,42,0.75)' },
              ]}>
              {audioMuted ? <MicOff size={20} color="#FFFFFF" /> : <Mic size={20} color="#FFFFFF" />}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={videoMuted ? t('prejoin.cameraOff') : t('prejoin.cameraOn')}
              onPress={handleToggleCamera}
              style={[
                styles.circleBtn,
                { backgroundColor: videoMuted ? theme.colors.danger : 'rgba(15,23,42,0.75)' },
              ]}>
              {videoMuted ? (
                <CameraOff size={20} color="#FFFFFF" />
              ) : (
                <Camera size={20} color="#FFFFFF" />
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('prejoin.flipCamera')}
              onPress={handleFlipCamera}
              style={[styles.circleBtn, { backgroundColor: 'rgba(15,23,42,0.75)' }]}>
              <RefreshCw size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <ClayCard elevated style={styles.card}>
          <ClayInput
            label={t('meetings.displayName')}
            value={displayName}
            editable={isGuest || !user?.name}
            onChangeText={setDisplayName}
          />

          <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textSecondary }]}>
            {t('prejoin.audioOutput')}
          </Text>
          <View style={styles.audioRow}>
            {audioModes.map(m => {
              const active = m.key === preferredAudioOutput;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => setPreferredAudioOutput(m.key)}
                  style={[
                    styles.audioChip,
                    {
                      backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                    },
                  ]}>
                  {m.key === 'bluetooth' ? (
                    <Bluetooth size={14} color={active ? '#FFFFFF' : theme.colors.textSecondary} />
                  ) : (
                    <Speaker size={14} color={active ? '#FFFFFF' : theme.colors.textSecondary} />
                  )}
                  <Text
                    style={[
                      theme.typography.caption,
                      { color: active ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.netRow}>
            {isConnected ? (
              <Wifi size={16} color={theme.colors.success} />
            ) : (
              <WifiOff size={16} color={theme.colors.danger} />
            )}
            <Text style={[theme.typography.caption, { color: theme.colors.textSecondary }]}>
              {isConnected ? t('prejoin.networkReady') : t('prejoin.networkOffline')}
            </Text>
          </View>

          <ClayButton
            title={t('prejoin.joinMeeting')}
            size="lg"
            disabled={!isConnected}
            onPress={handleJoin}
          />
        </ClayCard>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
    gap: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewBox: {
    height: 300,
    overflow: 'hidden',
    borderWidth: 1,
    justifyContent: 'flex-end',
  },
  cameraOffPlaceholder: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingBottom: 16,
  },
  circleBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    gap: 12,
  },
  audioRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  audioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  netRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
