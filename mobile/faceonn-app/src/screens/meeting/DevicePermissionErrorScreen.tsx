import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { ShieldAlert } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import {
  ensureMeetingMediaPermissions,
  openAppSystemSettings,
} from '@/services/permissionsService';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'DevicePermissionError'>;

export function DevicePermissionErrorScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const [checking, setChecking] = useState(false);
  const missing = route.params.missingPermissions;

  const handleRetry = async () => {
    setChecking(true);
    try {
      const res = await ensureMeetingMediaPermissions();
      if (res.granted) {
        navigation.goBack();
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <ScreenContainer
      scroll
      header={<HeaderBar title={t('permissions.deniedTitle')} onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.dangerSoft }]}>
          <ShieldAlert size={32} color={theme.colors.danger} />
        </View>
        <Text style={[theme.typography.h2, { color: theme.colors.textPrimary, textAlign: 'center' }]}>
          {t('permissions.deniedTitle')}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary, textAlign: 'center' }]}>
          Missing access: {missing.join(' & ')}. {t('permissions.permanentlyDenied')}
        </Text>
        <View style={styles.actions}>
          <ClayButton
            title={t('common.openSettings')}
            size="lg"
            onPress={() => openAppSystemSettings().catch(() => {})}
          />
          <ClayButton
            title="Retry Permission Check"
            variant="secondary"
            loading={checking}
            onPress={handleRetry}
          />
        </View>
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 24,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 10,
  },
});
