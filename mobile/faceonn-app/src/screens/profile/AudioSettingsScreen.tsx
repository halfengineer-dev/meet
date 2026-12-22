import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { Bluetooth, Headphones, Speaker, Volume2 } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { AudioOutputPreference, usePreferencesStore } from '@/store/usePreferencesStore';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { SettingsCard } from '@/components/ui/SettingsPrimitives';
import { pageMorph } from '@/components/morph';

type Props = StackScreenProps<RootStackParamList, 'AudioSettings'>;

export function AudioSettingsScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const audioMutedDefault = usePreferencesStore(state => state.audioMutedDefault);
  const setAudioMutedDefault = usePreferencesStore(state => state.setAudioMutedDefault);
  const preferredOutput = usePreferencesStore(state => state.preferredAudioOutput);
  const setPreferredOutput = usePreferencesStore(state => state.setPreferredAudioOutput);

  const outputs: Array<{ key: AudioOutputPreference; label: string; icon: React.ReactNode }> = [
    { key: 'auto', label: 'Automatic (System)', icon: <Volume2 size={18} color={theme.colors.primary} /> },
    { key: 'speaker', label: 'Speakerphone', icon: <Speaker size={18} color={theme.colors.primary} /> },
    { key: 'earpiece', label: 'Phone Earpiece', icon: <Headphones size={18} color={theme.colors.primary} /> },
    { key: 'bluetooth', label: 'Bluetooth Headset', icon: <Bluetooth size={18} color={theme.colors.primary} /> },
  ];

  return (
    <ZoomedSubScreen
      title={t('profile.audioSettings')}
      titleMorph={pageMorph('audioSettings')}
      onBack={() => navigation.goBack()}>
      <SettingsCard padded>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              Mute Microphone on Join
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              Join meetings with your microphone muted by default.
            </Text>
          </View>
          <Switch value={audioMutedDefault} onValueChange={setAudioMutedDefault} />
        </View>
      </SettingsCard>

      <SettingsCard padded>
        <View style={styles.optionsList}>
          <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
            Preferred Audio Routing
          </Text>
          {outputs.map(o => {
            const active = o.key === preferredOutput;
            return (
              <Pressable
                key={o.key}
                onPress={() => setPreferredOutput(o.key)}
                style={[
                  styles.option,
                  {
                    backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}>
                {o.icon}
                <Text
                  style={[
                    theme.typography.bodyMedium,
                    styles.flex,
                    { color: active ? theme.colors.primary : theme.colors.textPrimary },
                  ]}>
                  {o.label}
                </Text>
                {active ? (
                  <Text style={[theme.typography.caption, { color: theme.colors.primary }]}>
                    Selected
                  </Text>
                ) : null}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionsList: {
    gap: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
});
