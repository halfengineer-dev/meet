import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Mail, X } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { invitationService } from '@/api/invitationService';
import { ReceivedInvitation } from '@/api/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useTheme } from '@/theme/useTheme';

type Props = StackScreenProps<RootStackParamList, 'Invitations'>;
type Filter = 'pending' | 'accepted' | 'declined';

export function InvitationsScreen({ navigation }: Props) {
  const theme = useTheme();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('pending');

  const { data: invitations = [], isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['invitations', 'received'],
    queryFn: () => invitationService.listReceivedInvitations(),
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'accepted' | 'declined' }) =>
      invitationService.respondToInvitation(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invitations', 'received'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const filtered = useMemo(
    () => invitations.filter(i => i.status === filter),
    [filter, invitations],
  );

  const renderItem = ({ item }: { item: ReceivedInvitation }) => (
    <ClayCard elevated style={styles.card}>
      <View style={styles.topRow}>
        <Badge
          label={item.status.toUpperCase()}
          tone={
            item.status === 'accepted' ? 'success' : item.status === 'declined' ? 'danger' : 'warning'
          }
        />
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
          ID: {item.roomId}
        </Text>
      </View>

      <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
        {item.meetingTitle}
      </Text>

      <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
        Host: {item.hostName || item.hostEmail || 'Faceonn Host'}
      </Text>

      {item.scheduledAt ? (
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
          {dayjs(item.scheduledAt).format('ddd, MMM D, YYYY • h:mm A')} ({item.durationMinutes} min)
        </Text>
      ) : null}

      <View style={styles.actions}>
        {item.status === 'pending' ? (
          <>
            <ClayButton
              title="Accept"
              size="sm"
              style={{ flex: 1 }}
              icon={<Check size={16} color="#FFFFFF" />}
              loading={respondMutation.isPending}
              onPress={() => respondMutation.mutate({ id: item.id, status: 'accepted' })}
            />
            <ClayButton
              title="Decline"
              size="sm"
              variant="outline"
              style={{ flex: 1 }}
              icon={<X size={16} color={theme.colors.danger} />}
              onPress={() => respondMutation.mutate({ id: item.id, status: 'declined' })}
            />
          </>
        ) : null}
        {item.status === 'accepted' ? (
          <ClayButton
            title="Join Meeting"
            size="sm"
            onPress={() => navigation.navigate('WaitingRoom', { roomId: item.roomId })}
          />
        ) : null}
      </View>
    </ClayCard>
  );

  return (
    <ScreenContainer header={<HeaderBar title="Invitations" onBack={() => navigation.goBack()} />}>
      <View style={styles.tabsRow}>
        {(['pending', 'accepted', 'declined'] as const).map(key => {
          const active = filter === key;
          return (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? theme.colors.primary : theme.colors.surface,
                  borderColor: active ? theme.colors.primary : theme.colors.border,
                },
              ]}>
              <Text
                style={[
                  theme.typography.caption,
                  { color: active ? '#FFFFFF' : theme.colors.textSecondary },
                ]}>
                {key.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={i => i.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={isRefetching || isLoading} onRefresh={refetch} />
        }
        ListEmptyComponent={
          <EmptyState
            icon={<Mail size={24} color={theme.colors.primary} />}
            title={`No ${filter} invitations`}
            description="Invitations sent to your account email appear here."
          />
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 6,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  list: {
    paddingVertical: 10,
    gap: 12,
  },
  card: {
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
});
