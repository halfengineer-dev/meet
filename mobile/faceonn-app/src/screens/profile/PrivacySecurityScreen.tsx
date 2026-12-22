import React, { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, Lock, Trash2 } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { authService } from '@/api/authService';
import { normalizeAxiosError } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { getEnvConfig } from '@/config/env';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { SettingsCard } from '@/components/ui/SettingsPrimitives';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { pageMorph } from '@/components/morph';

type Props = StackScreenProps<RootStackParamList, 'PrivacySecurity'>;

export function PrivacySecurityScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();
  const env = getEnvConfig();
  const logout = useAuthStore(state => state.logout);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => authService.listSessions(),
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => authService.revokeSession(sessionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth', 'sessions'] }),
  });

  const changePwMutation = useMutation({
    mutationFn: () =>
      authService.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Password Updated', 'Your account password has been updated securely.');
    },
    onError: err => setPwError(normalizeAxiosError(err).message),
  });

  const handleChangePassword = () => {
    setPwError(null);
    if (!currentPassword || !newPassword) {
      setPwError('Enter your current and new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('Password must be at least 8 characters.');
      return;
    }
    changePwMutation.mutate();
  };

  return (
    <ZoomedSubScreen
      title={t('profile.privacySecurity')}
      titleMorph={pageMorph('privacySecurity')}
      keyboardAware
      onBack={() => navigation.goBack()}>
      <SettingsCard padded>
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Lock size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
              {t('profile.changePassword')}
            </Text>
          </View>
          <ClayInput
            label="Current Password"
            secureTextEntry
            value={currentPassword}
            onChangeText={setCurrentPassword}
          />
          <ClayInput
            label="New Password"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <ClayInput
            label="Confirm New Password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          {pwError ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{pwError}</Text>
          ) : null}
          <ClayButton
            title={t('profile.changePassword')}
            loading={changePwMutation.isPending}
            onPress={handleChangePassword}
          />
        </View>
      </SettingsCard>

      <SettingsCard padded>
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Laptop size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
              {t('profile.activeSessions')} ({sessionsQuery.data?.length || 0})
            </Text>
          </View>
          {(sessionsQuery.data || []).map(sess => (
            <View
              key={sess.id}
              style={[styles.sessRow, { borderColor: theme.colors.borderSubtle }]}>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                  {sess.userAgent || 'Faceonn Session'}
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                  {sess.ipAddress || 'Unknown IP'} • Last active {dayjs(sess.lastUsedAt).format('MMM D, h:mm A')}
                </Text>
              </View>
              <Pressable onPress={() => revokeMutation.mutate(sess.id)} hitSlop={10}>
                <Trash2 size={18} color={theme.colors.danger} />
              </Pressable>
            </View>
          ))}
        </View>
      </SettingsCard>

      <SettingsCard padded>
        <View style={styles.card}>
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
          <ClayButton
            title={t('auth.logout')}
            variant="danger"
            onPress={async () => {
              await logout();
              navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
            }}
          />
        </View>
      </SettingsCard>
    </ZoomedSubScreen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  card: {
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
});
