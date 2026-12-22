import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { ShieldAlert } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'ResetPassword'>;

export function ResetPasswordScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();

  return (
    <ScreenContainer
      scroll
      header={<HeaderBar title={t('auth.resetTitle')} onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.warningSoft }]}>
          <ShieldAlert size={28} color={theme.colors.warning} />
        </View>
        <Text style={[theme.typography.h2, { color: theme.colors.textPrimary }, styles.title]}>
          {t('auth.resetTitle')}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.desc]}>
          {t('auth.resetSubtitle')}
        </Text>
        <Text style={[theme.typography.bodySmall, { color: theme.colors.textMuted }, styles.desc]}>
          Ask your Faceonn administrator to reset your password or update it inside Profile → Privacy & Security after signing in.
        </Text>
        <View style={styles.btnWrap}>
          <ClayButton title={t('welcome.signIn')} onPress={() => navigation.navigate('Login')} />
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
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  desc: {
    textAlign: 'center',
    marginBottom: 12,
  },
  btnWrap: {
    width: '100%',
    marginTop: 8,
  },
});
