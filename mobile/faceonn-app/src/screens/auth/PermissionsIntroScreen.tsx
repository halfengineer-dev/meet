import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { Bell, Bluetooth, Camera, Mic, MonitorUp } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { requestNotificationPermission } from '@/services/permissionsService';

type Props = StackScreenProps<RootStackParamList, 'PermissionsIntro'>;

export function PermissionsIntroScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const [busy, setBusy] = useState(false);

  const items = [
    {
      key: 'camera',
      icon: <Camera size={20} color={theme.colors.primary} />,
      title: t('permissions.cameraTitle'),
      desc: t('permissions.cameraDesc'),
    },
    {
      key: 'mic',
      icon: <Mic size={20} color={theme.colors.success} />,
      title: t('permissions.micTitle'),
      desc: t('permissions.micDesc'),
    },
    {
      key: 'notif',
      icon: <Bell size={20} color={theme.colors.warning} />,
      title: t('permissions.notifTitle'),
      desc: t('permissions.notifDesc'),
    },
    {
      key: 'bt',
      icon: <Bluetooth size={20} color={theme.colors.info} />,
      title: t('permissions.bluetoothTitle'),
      desc: t('permissions.bluetoothDesc'),
    },
    {
      key: 'screen',
      icon: <MonitorUp size={20} color={theme.colors.primary} />,
      title: t('permissions.screenShareTitle'),
      desc: t('permissions.screenShareDesc'),
    },
  ];

  const handleContinue = async () => {
    setBusy(true);
    try {
      // Request notification permission politely; camera/mic/screen are requested just-in-time at Prejoin/ScreenShare
      await requestNotificationPermission().catch(() => false);
    } finally {
      setBusy(false);
      const nextRoute = route.params?.nextRoute || 'Welcome';
      navigation.replace(nextRoute);
    }
  };

  return (
    <ScreenContainer
      scroll
      header={<HeaderBar title={t('permissions.title')} onBack={() => navigation.goBack()} />}>
      <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.subtitle]}>
        {t('permissions.subtitle')}
      </Text>

      <View style={styles.list}>
        {items.map(item => (
          <ClayCard key={item.key} style={styles.itemCard}>
            <View style={styles.row}>
              <View style={[styles.iconBox, { backgroundColor: theme.colors.primarySoft }]}>
                {item.icon}
              </View>
              <View style={styles.textCol}>
                <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                  {item.desc}
                </Text>
              </View>
            </View>
          </ClayCard>
        ))}
      </View>

      <View style={styles.footer}>
        <ClayButton title={t('permissions.grantNow')} size="lg" loading={busy} onPress={handleContinue} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  subtitle: {
    marginTop: 14,
    marginBottom: 16,
  },
  list: {
    gap: 12,
  },
  itemCard: {
    paddingVertical: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 3,
  },
  footer: {
    marginTop: 24,
  },
});
