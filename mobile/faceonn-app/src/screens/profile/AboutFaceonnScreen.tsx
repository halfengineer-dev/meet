import React from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import DeviceInfo from 'react-native-device-info';
import { RootStackParamList } from '@/navigation/types';
import { getEnvConfig } from '@/config/env';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { SettingsCard } from '@/components/ui/SettingsPrimitives';
import { ClayButton } from '@/components/ui/ClayButton';
import { pageMorph } from '@/components/morph';

type Props = StackScreenProps<RootStackParamList, 'AboutFaceonn'>;

export function AboutFaceonnScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const env = getEnvConfig();

  return (
    <ZoomedSubScreen
      title={t('profile.about')}
      titleMorph={pageMorph('aboutFaceonn')}
      onBack={() => navigation.goBack()}>
      <SettingsCard padded>
        <View style={styles.card}>
          <Image
            source={require('@/assets/images/faceonn-mark.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>Faceonn</Text>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
            Version {DeviceInfo.getVersion()} (Build {DeviceInfo.getBuildNumber()})
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
            Environment: {env.env.toUpperCase()} • Copyright © {new Date().getFullYear()} Faceonn
          </Text>

          <View style={styles.actions}>
            <ClayButton
              title={t('welcome.privacy')}
              variant="outline"
              onPress={() => Linking.openURL(env.privacyPolicyUrl).catch(() => {})}
            />
            <ClayButton
              title={t('welcome.terms')}
              variant="outline"
              onPress={() => Linking.openURL(env.termsUrl).catch(() => {})}
            />
          </View>
        </View>
      </SettingsCard>
    </ZoomedSubScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: 12,
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 72,
    height: 58,
    marginBottom: 8,
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 18,
  },
});
