import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { CheckCircle2, Clock } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { useAuthStore } from '@/store/useAuthStore';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'AccountVerification'>;

export function AccountVerificationScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const isVerified = Boolean(user?.emailVerified);

  return (
    <ScreenContainer
      scroll
      header={<HeaderBar title={t('auth.verificationTitle')} onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View
          style={[
            styles.iconBox,
            { backgroundColor: isVerified ? theme.colors.successSoft : theme.colors.warningSoft },
          ]}>
          {isVerified ? (
            <CheckCircle2 size={30} color={theme.colors.success} />
          ) : (
            <Clock size={30} color={theme.colors.warning} />
          )}
        </View>

        <Badge
          label={isVerified ? 'VERIFIED' : 'ADMIN MANAGED'}
          tone={isVerified ? 'success' : 'warning'}
        />

        <Text style={[theme.typography.h2, { color: theme.colors.textPrimary }, styles.email]}>
          {user?.email || 'No active account'}
        </Text>

        <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.desc]}>
          {isVerified ? t('auth.verificationVerified') : t('auth.verificationPending')}
        </Text>

        <View style={styles.btnWrap}>
          <ClayButton title={t('common.done')} onPress={() => navigation.goBack()} />
        </View>
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 20,
    padding: 24,
    alignItems: 'center',
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  email: {
    marginTop: 12,
    textAlign: 'center',
  },
  desc: {
    marginTop: 8,
    textAlign: 'center',
  },
  btnWrap: {
    width: '100%',
    marginTop: 20,
  },
});
