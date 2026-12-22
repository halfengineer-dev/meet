import React from 'react';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { SignInForm } from '@/components/auth/AuthSheetForms';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

type Props = StackScreenProps<RootStackParamList, 'Login'>;

export function LoginScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('welcome.signIn')} onBack={() => navigation.goBack()} />}>
      <View style={styles.headerBlock}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('auth.signInTitle')}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.sub]}>
          {t('auth.signInSubtitle')}
        </Text>
      </View>

      <ClayCard elevated style={styles.card}>
        <SignInForm
          prefillEmail={route.params?.prefillEmail}
          onAuthenticated={() => navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] })}
          onForgotPassword={email => navigation.navigate('ForgotPassword', { email })}
          onSwitchToSignUp={() => navigation.replace('Register')}
        />
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    marginTop: 18,
    marginBottom: 18,
  },
  sub: {
    marginTop: 6,
  },
  card: {
    padding: 18,
  },
});
