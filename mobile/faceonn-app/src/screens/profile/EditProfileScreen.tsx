import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation } from '@tanstack/react-query';
import { Link2, User as UserIcon } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { authService } from '@/api/authService';
import { normalizeAxiosError } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Avatar } from '@/components/ui/Avatar';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'EditProfile'>;

export function EditProfileScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const updateUser = useAuthStore(state => state.updateUser);

  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      authService.updateProfile({
        name: name.trim(),
        avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
      }),
    onSuccess: updated => {
      updateUser(updated);
      Alert.alert('Profile Saved', 'Your Faceonn profile has been updated.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    },
    onError: err => setError(normalizeAxiosError(err).message),
  });

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('profile.editProfile')} onBack={() => navigation.goBack()} />}>
      <ClayCard elevated style={styles.card}>
        <View style={styles.avatarWrap}>
          <Avatar name={name || user?.name} email={user?.email} avatarUrl={avatarUrl || null} size={76} />
        </View>

        <ClayInput
          label={t('auth.fullName')}
          value={name}
          onChangeText={setName}
          leftIcon={<UserIcon size={18} color={theme.colors.textMuted} />}
        />

        <ClayInput
          label="Email (managed by organization)"
          value={user?.email || ''}
          editable={false}
        />

        <ClayInput
          label="Avatar Image URL (optional)"
          placeholder="https://..."
          autoCapitalize="none"
          value={avatarUrl}
          onChangeText={setAvatarUrl}
          leftIcon={<Link2 size={18} color={theme.colors.textMuted} />}
        />

        {error ? (
          <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
        ) : null}

        <ClayButton
          title={t('common.save')}
          size="lg"
          loading={mutation.isPending}
          onPress={() => {
            setError(null);
            if (!name.trim()) {
              setError('Full name is required.');
              return;
            }
            mutation.mutate();
          }}
        />
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    gap: 14,
  },
  avatarWrap: {
    alignItems: 'center',
    marginBottom: 4,
  },
});
