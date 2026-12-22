import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { WifiOff } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'ConnectionError'>;

export function ConnectionErrorScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const { title, message, roomId, canRetry = true } = route.params;

  return (
    <ScreenContainer
      scroll
      header={<HeaderBar title="Connection Status" onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.dangerSoft }]}>
          <WifiOff size={32} color={theme.colors.danger} />
        </View>
        <Text style={[theme.typography.h2, { color: theme.colors.textPrimary, textAlign: 'center' }]}>
          {title}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary, textAlign: 'center' }]}>
          {message}
        </Text>

        <View style={styles.actions}>
          {canRetry && roomId ? (
            <ClayButton
              title={t('common.retry')}
              size="lg"
              onPress={() => navigation.replace('WaitingRoom', { roomId })}
            />
          ) : null}
          <ClayButton
            title={user ? t('conference.returnDashboard') : 'Return Home'}
            variant="outline"
            onPress={() =>
              navigation.reset({
                index: 0,
                routes: [{ name: user ? 'MainTabs' : 'Welcome' }],
              })
            }
          />
        </View>
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 28,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 68,
    height: 68,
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
