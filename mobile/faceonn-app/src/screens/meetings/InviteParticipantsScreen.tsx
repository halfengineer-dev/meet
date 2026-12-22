import React, { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Clipboard from '@react-native-clipboard/clipboard';
import { Copy, Search, Share2, Trash2, UserPlus } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { invitationService } from '@/api/invitationService';
import { normalizeAxiosError } from '@/api/client';
import { UserSearchResult } from '@/api/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'InviteParticipants'>;

export function InviteParticipantsScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();
  const { meetingId } = route.params;

  const [emailInput, setEmailInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => meetingService.getMeetingDetails(meetingId),
  });

  const addMutation = useMutation({
    mutationFn: (emails: string[]) => invitationService.addInvitations(meetingId, emails),
    onSuccess: () => {
      setEmailInput('');
      qc.invalidateQueries({ queryKey: ['meeting', meetingId] });
    },
    onError: err => setError(normalizeAxiosError(err).message),
  });

  const removeMutation = useMutation({
    mutationFn: (invId: string) => invitationService.removeInvitation(meetingId, invId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meeting', meetingId] }),
  });

  const handleSearchContacts = async (q: string) => {
    setSearchQuery(q);
    if (q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    try {
      const users = await meetingService.searchUsers(q.trim());
      setSearchResults(users);
    } catch {
      setSearchResults([]);
    }
  };

  const handleAddEmails = () => {
    setError(null);
    const list = emailInput
      .split(/[\s,;]+/)
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
    if (list.length === 0) {
      setError('Enter one or more email addresses.');
      return;
    }
    addMutation.mutate(list);
  };

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('meetings.inviteParticipants')} onBack={() => navigation.goBack()} />}>
      <View style={styles.wrap}>
        <ClayCard elevated style={styles.card}>
          <ClayInput
            label="Search Faceonn Directory"
            placeholder="Search by name or email..."
            value={searchQuery}
            onChangeText={handleSearchContacts}
            leftIcon={<Search size={18} color={theme.colors.textMuted} />}
          />

          {searchResults.map(u => (
            <Pressable
              key={u.id}
              onPress={() => {
                addMutation.mutate([u.email]);
                setSearchQuery('');
                setSearchResults([]);
              }}
              style={[styles.resultRow, { borderColor: theme.colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                  {u.name || u.email}
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                  {u.email}
                </Text>
              </View>
              <UserPlus size={18} color={theme.colors.primary} />
            </Pressable>
          ))}

          <ClayInput
            label="Invite by Email"
            placeholder="teammate@company.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={emailInput}
            onChangeText={setEmailInput}
          />

          {error ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
          ) : null}

          <ClayButton
            title="Send Invitations"
            loading={addMutation.isPending}
            onPress={handleAddEmails}
          />

          {data?.invitationText ? (
            <View style={styles.shareRow}>
              <ClayButton
                title={copied ? t('common.copied') : t('meetings.copyInvite')}
                variant="secondary"
                size="sm"
                style={{ flex: 1 }}
                icon={<Copy size={16} color={theme.colors.primary} />}
                onPress={() => {
                  Clipboard.setString(data.invitationText);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
              />
              <ClayButton
                title={t('common.share')}
                variant="outline"
                size="sm"
                style={{ flex: 1 }}
                icon={<Share2 size={16} color={theme.colors.textPrimary} />}
                onPress={() => Share.share({ message: data.invitationText }).catch(() => {})}
              />
            </View>
          ) : null}
        </ClayCard>

        <ClayCard style={styles.card}>
          <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
            Invited Participants ({data?.invitees?.length || 0})
          </Text>
          {(data?.invitees || []).length === 0 ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.textMuted }]}>
              No participants invited yet.
            </Text>
          ) : (
            data?.invitees.map(inv => (
              <View
                key={inv.id}
                style={[styles.inviteeRow, { borderColor: theme.colors.borderSubtle }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                    {inv.email}
                  </Text>
                  <Badge label={inv.status.toUpperCase()} tone="neutral" style={{ marginTop: 4 }} />
                </View>
                <Pressable
                  onPress={() => removeMutation.mutate(inv.id)}
                  hitSlop={10}
                  accessibilityLabel={`Remove ${inv.email}`}>
                  <Trash2 size={18} color={theme.colors.danger} />
                </Pressable>
              </View>
            ))
          )}
        </ClayCard>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
    gap: 14,
  },
  card: {
    gap: 12,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  shareRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inviteeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
  },
});
