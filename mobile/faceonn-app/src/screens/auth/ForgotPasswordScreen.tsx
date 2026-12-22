import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { Mail, ShieldAlert } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { getEnvConfig } from '@/config/env';

type Props = StackScreenProps<RootStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const env = getEnvConfig();
  const [email, setEmail] = useState(route.params?.email || '');
  const [checked, setChecked] = useState(false);

  const handleCheck = () => {
    setChecked(true);
  };

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('auth.forgotTitle')} onBack={() => navigation.goBack()} />}>
      <View style={styles.header}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('auth.forgotTitle')}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.sub]}>
          {t('auth.forgotSubtitle')}
        </Text>
      </View>

      <ClayCard elevated style={styles.card}>
        <ClayInput
          label={t('auth.email')}
          placeholder={t('auth.emailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
          leftIcon={<Mail size={18} color={theme.colors.textMuted} />}
        />

        <View
          style={[
            styles.notice,
            { backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warning },
          ]}>
          <ShieldAlert size={18} color={theme.colors.warning} />
          <Text style={[theme.typography.bodySmall, { color: theme.colors.textPrimary, flex: 1 }]}>
            {t('auth.forgotBackendNotice')}
          </Text>
        </View>

        <View style={styles.actions}>
          <ClayButton
            title="Contact Workspace Support"
            onPress={() => {
              const subject = encodeURIComponent(`Password Reset Request (${email || 'Faceonn User'})`);
              Linking.openURL(`mailto:${env.supportEmail}?subject=${subject}`).catch(() => {});
              handleCheck();
            }}
          />
          <ClayButton
            title="Back to Sign In"
            variant="outline"
            onPress={() => navigation.navigate('Login', { prefillEmail: email })}
          />
        </View>

        {checked ? (
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 12 }]}>
            If your email client did not open, reach out to {env.supportEmail} or your organization administrator.
          </Text>
        ) : null}
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: 18,
    marginBottom: 18,
  },
  sub: {
    marginTop: 6,
  },
  card: {
    padding: 18,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 16,
    marginBottom: 18,
  },
  actions: {
    gap: 10,
  },
});
