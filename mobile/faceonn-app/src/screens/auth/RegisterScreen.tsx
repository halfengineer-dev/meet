import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { SignUpForm } from '@/components/auth/AuthSheetForms';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'Register'>;

export function RegisterScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('auth.registerTitle')} onBack={() => navigation.goBack()} />}>
      <View style={styles.headerBlock}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('auth.registerTitle')}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.sub]}>
          {t('auth.registerSubtitle')}
        </Text>
      </View>

      <ClayCard elevated style={styles.card}>
        <SignUpForm
          onAuthenticated={() => navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] })}
          onSwitchToSignIn={() => navigation.replace('Login')}
        />
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    marginTop: 14,
    marginBottom: 14,
  },
  sub: {
    marginTop: 4,
  },
  card: {
    padding: 18,
  },
});
