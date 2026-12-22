import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayCard } from '@/components/ui/ClayCard';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'MeetingSearch'>;
type FilterKey = 'all' | 'upcoming' | 'recurring' | 'past' | 'cancelled';

export function MeetingSearchScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');

  const { data: meetings = [], isLoading, refetch } = useQuery({
    queryKey: ['meetings', 'all'],
    queryFn: () => meetingService.listMeetings(),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return meetings.filter(m => {
      if (filter === 'upcoming' && (m.status === 'ended' || m.status === 'cancelled' || m.seriesStatus === 'cancelled')) {
        return false;
      }
      if (filter === 'recurring' && m.meetingType !== 'recurring') {
        return false;
      }
      if (filter === 'past' && m.status !== 'ended') {
        return false;
      }
      if (filter === 'cancelled' && m.status !== 'cancelled' && m.seriesStatus !== 'cancelled') {
        return false;
      }
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.roomId.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q)
      );
    });
  }, [filter, meetings, query]);

  const filters: Array<{ key: FilterKey; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'upcoming', label: t('meetings.upcoming') },
    { key: 'recurring', label: t('meetings.recurring') },
    { key: 'past', label: t('meetings.previous') },
    { key: 'cancelled', label: t('meetings.cancelled') },
  ];

  return (
    <ScreenContainer
      header={<HeaderBar title="Search Meetings" onBack={() => navigation.goBack()} />}>
      <View style={styles.searchWrap}>
        <ClayInput
          placeholder={t('home.searchMeetings')}
          value={query}
          onChangeText={setQuery}
          autoFocus
          leftIcon={<Search size={18} color={theme.colors.textMuted} />}
        />

        <View style={styles.filterRow}>
          {filters.map(f => {
            const active = f.key === filter;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surface,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                    borderRadius: theme.radius.pill,
                  },
                ]}>
                <Text
                  style={[
                    theme.typography.caption,
                    { color: active ? '#FFFFFF' : theme.colors.textSecondary },
                  ]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        refreshing={isLoading}
        onRefresh={refetch}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            icon={<Search size={22} color={theme.colors.primary} />}
            title="No matching meetings"
            description="Try a different title, meeting ID, or filter."
          />
        }
        renderItem={({ item }) => (
          <ClayCard
            onPress={() => navigation.navigate('MeetingDetails', { meetingId: item.id })}
            style={styles.card}>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text numberOfLines={1} style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                  {item.roomId} •{' '}
                  {dayjs(item.scheduledAt || item.createdAt).format('MMM D, YYYY • h:mm A')}
                </Text>
              </View>
              <Badge
                label={item.status.toUpperCase()}
                tone={item.status === 'cancelled' ? 'danger' : item.status === 'active' ? 'success' : 'neutral'}
              />
            </View>
          </ClayCard>
        )}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    paddingTop: 12,
    gap: 10,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  list: {
    paddingVertical: 14,
    gap: 10,
  },
  card: {
    paddingVertical: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
