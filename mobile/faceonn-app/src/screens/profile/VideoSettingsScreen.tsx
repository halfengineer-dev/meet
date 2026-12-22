import React from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { usePreferencesStore, VideoQualityPreference } from '@/store/usePreferencesStore';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { SettingsCard } from '@/components/ui/SettingsPrimitives';
import { pageMorph } from '@/components/morph';

type Props = StackScreenProps<RootStackParamList, 'VideoSettings'>;

export function VideoSettingsScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const videoMutedDefault = usePreferencesStore(state => state.videoMutedDefault);
  const setVideoMutedDefault = usePreferencesStore(state => state.setVideoMutedDefault);
  const mirrorVideo = usePreferencesStore(state => state.mirrorVideo);
  const setMirrorVideo = usePreferencesStore(state => state.setMirrorVideo);
  const videoQuality = usePreferencesStore(state => state.videoQuality);
  const setVideoQuality = usePreferencesStore(state => state.setVideoQuality);
  const autoPipEnabled = usePreferencesStore(state => state.autoPipEnabled);
  const setAutoPipEnabled = usePreferencesStore(state => state.setAutoPipEnabled);

  const pipPlatformStatus =
    Platform.OS === 'android'
      ? 'Automatic PiP supported when pressing Home on Android 8+.'
      : 'PiP uses iOS AVPictureInPicture for active remote video and manual PiP fallback when switching apps.';

  const qualities: Array<{ key: VideoQualityPreference; label: string; desc: string }> = [
    { key: 'auto', label: 'Adaptive', desc: 'Automatically adjusts to network speed' },
    { key: 'hd', label: 'HD (720p)', desc: 'Sharpest video quality on Wi-Fi / 5G' },
    { key: 'sd', label: 'Standard (360p)', desc: 'Balanced quality and battery usage' },
    { key: 'low', label: 'Low Bandwidth', desc: 'Audio-focused for weak cellular signals' },
  ];

  return (
    <ZoomedSubScreen
      title={t('profile.videoSettings')}
      titleMorph={pageMorph('videoSettings')}
      onBack={() => navigation.goBack()}>
      <SettingsCard padded>
        <View style={styles.list}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                Turn Off Camera on Join
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                Start calls with your camera disabled until you turn it on.
              </Text>
            </View>
            <Switch value={videoMutedDefault} onValueChange={setVideoMutedDefault} />
          </View>

          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                Mirror My Video
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                Flip self-view horizontally during prejoin and meetings.
              </Text>
            </View>
            <Switch value={mirrorVideo} onValueChange={setMirrorVideo} />
          </View>

          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                Automatic Picture-in-Picture
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                {pipPlatformStatus}
              </Text>
            </View>
            <Switch
              testID="auto-pip-switch"
              value={autoPipEnabled}
              onValueChange={setAutoPipEnabled}
            />
          </View>
        </View>
      </SettingsCard>

      <SettingsCard padded>
        <View style={styles.list}>
          <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
            Video Quality Preference
          </Text>
          {qualities.map(q => {
            const active = q.key === videoQuality;
            return (
              <Pressable
                key={q.key}
                onPress={() => setVideoQuality(q.key)}
                style={[
                  styles.option,
                  {
                    backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}>
                <View style={styles.flex}>
                  <Text
                    style={[
                      theme.typography.bodyMedium,
                      { color: active ? theme.colors.primary : theme.colors.textPrimary },
                    ]}>
                    {q.label}
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                    {q.desc}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </SettingsCard>
    </ZoomedSubScreen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  list: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  option: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
});
