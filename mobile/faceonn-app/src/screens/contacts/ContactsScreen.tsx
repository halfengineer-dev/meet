import React, { useState } from 'react';
import { FlatList, Share, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useQuery } from '@tanstack/react-query';
import { Mail, Search, Share2, Users } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { invitationService } from '@/api/invitationService';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  FLOATING_TAB_CLEARANCE,
  useOptionalTabBarScroll,
} from '@/components/navigation/TabBarScrollContext';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Nav = StackNavigationProp<RootStackParamList>;

export function ContactsScreen() {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const navigation = useNavigation<Nav>();
  const tabScroll = useOptionalTabBarScroll();
  const [query, setQuery] = useState('');

  const { data: users = [], isLoading, refetch } = useQuery({
    queryKey: ['contacts', 'directory', query],
    queryFn: () => meetingService.searchUsers(query.trim()),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['invitations', 'received'],
    queryFn: () => invitationService.listReceivedInvitations(),
  });

  const pendingCount = invitations.filter(i => i.status === 'pending').length;

  return (
    <ScreenContainer>
      <View style={styles.headerRow}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('tabs.contacts')}
        </Text>
        <ClayButton
          title={pendingCount > 0 ? `Invitations (${pendingCount})` : 'Invitations'}
          size="sm"
          variant="secondary"
          fullWidth={false}
          icon={<Mail size={16} color={theme.colors.primary} />}
          onPress={() => navigation.navigate('Invitations')}
        />
      </View>

      <ClayInput
        placeholder="Search organization teammates..."
        value={query}
        onChangeText={setQuery}
        leftIcon={<Search size={18} color={theme.colors.textMuted} />}
        containerStyle={styles.searchBox}
      />

      <FlatList
        data={users}
        keyExtractor={u => u.id}
        refreshing={isLoading}
        onRefresh={refetch}
        scrollEventThrottle={16}
        onScroll={tabScroll?.handleScroll}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            icon={<Users size={24} color={theme.colors.primary} />}
            title="No directory contacts found"
            description="Search teammates by name or email to invite them to a meeting."
          />
        }
        renderItem={({ item }) => (
          <ClayCard style={styles.card}>
            <View style={styles.row}>
              <Avatar name={item.name} email={item.email} avatarUrl={item.avatarUrl} size={42} />
              <View style={styles.info}>
                <Text numberOfLines={1} style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                  {item.name || item.email}
                </Text>
                <Text numberOfLines={1} style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                  {item.email}
                </Text>
              </View>
              <Badge label="DIRECTORY" tone="info" />
              <ClayButton
                title="Invite"
                size="sm"
                variant="outline"
                fullWidth={false}
                icon={<Share2 size={14} color={theme.colors.textPrimary} />}
                onPress={() =>
                  Share.share({
                    message: `Join me on Faceonn: https://faceonn.com`,
                  }).catch(() => {})
                }
              />
            </View>
          </ClayCard>
        )}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginBottom: 12,
  },
  searchBox: {
    marginBottom: 12,
  },
  list: {
    paddingVertical: 8,
    gap: 10,
    paddingBottom: FLOATING_TAB_CLEARANCE,
  },
  card: {
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  info: {
    flex: 1,
    gap: 2,
  },
});
