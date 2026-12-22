import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Plus, Repeat, Search, Video } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { Meeting } from '@/api/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { ClayInput } from '@/components/ui/ClayInput';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  FLOATING_TAB_CLEARANCE,
  useOptionalTabBarScroll,
} from '@/components/navigation/TabBarScrollContext';
import { meetingMorph, Morph, ZoomLink } from '@/components/morph';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Nav = StackNavigationProp<RootStackParamList>;
type TabKey = 'upcoming' | 'previous' | 'recurring' | 'cancelled';

const PAGE_SIZE = 15;

export function MeetingsScreen() {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const navigation = useNavigation<Nav>();
  const tabScroll = useOptionalTabBarScroll();
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const { data: allMeetings = [], isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['meetings', 'all'],
    queryFn: () => meetingService.listMeetings(),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allMeetings.filter(m => {
      const isCancelled = m.status === 'cancelled' || m.seriesStatus === 'cancelled';
      if (activeTab === 'cancelled') {
        if (!isCancelled) return false;
      } else if (activeTab === 'recurring') {
        if (m.meetingType !== 'recurring' || isCancelled) return false;
      } else if (activeTab === 'previous') {
        if (m.status !== 'ended' && !isCancelled) return false;
      } else {
        if (isCancelled || m.status === 'ended') return false;
      }

      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.roomId.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      const ta = new Date(a.scheduledAt || a.createdAt).getTime();
      const tb = new Date(b.scheduledAt || b.createdAt).getTime();
      return activeTab === 'previous' ? tb - ta : ta - tb;
    });
  }, [activeTab, allMeetings, search]);

  const paginated = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'upcoming', label: t('meetings.upcoming') },
    { key: 'previous', label: t('meetings.previous') },
    { key: 'recurring', label: t('meetings.recurring') },
    { key: 'cancelled', label: t('meetings.cancelled') },
  ];

  const renderMeeting = ({ item }: { item: Meeting }) => {
    const isCancelled = item.status === 'cancelled' || item.seriesStatus === 'cancelled';
    const isActive = item.status === 'active';
    const titleId = meetingMorph(item.id, 'title');
    const metaId = meetingMorph(item.id, 'meta');
    return (
      <ZoomLink
        onPress={() => navigation.navigate('MeetingDetails', { meetingId: item.id })}
        morphIds={[titleId, metaId]}>
        <ClayCard elevated style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.titleCol}>
              <View style={styles.badgeRow}>
                {item.meetingType === 'recurring' ? (
                  <Badge label="RECURRING" tone="primary" />
                ) : (
                  <Badge label={item.meetingType.toUpperCase()} tone="info" />
                )}
                <Badge
                  label={isCancelled ? 'CANCELLED' : item.status.toUpperCase()}
                  tone={isCancelled ? 'danger' : isActive ? 'success' : 'neutral'}
                />
              </View>
              <Morph id={titleId} role="source" style={styles.hug}>
                <Text numberOfLines={1} style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
                  {item.title}
                </Text>
              </Morph>
            </View>
          </View>

          <Morph id={metaId} role="source" style={styles.hug}>
            <View style={styles.metaRow}>
              <Calendar size={14} color={theme.colors.textMuted} />
              <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                {item.scheduledAt
                  ? `${dayjs(item.scheduledAt).format('ddd, MMM D • h:mm A')} (${item.durationMinutes} min)`
                  : `Created ${dayjs(item.createdAt).format('MMM D, h:mm A')}`}
              </Text>
            </View>
          </Morph>

          <View style={styles.cardFooter}>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              ID: {item.roomId}
            </Text>
            {!isCancelled && item.status !== 'ended' ? (
              <ClayButton
                title={isActive ? 'Join' : 'Start / Join'}
                size="sm"
                fullWidth={false}
                onPress={() => navigation.navigate('WaitingRoom', { roomId: item.roomId })}
              />
            ) : null}
          </View>
        </ClayCard>
      </ZoomLink>
    );
  };

  return (
    <ScreenContainer>
      <View style={styles.headerRow}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('tabs.meetings')}
        </Text>
        <View style={styles.headerActions}>
          <ClayButton
            title="Join"
            size="sm"
            variant="outline"
            fullWidth={false}
            onPress={() => navigation.navigate('JoinMeeting')}
          />
          <ClayButton
            title="Schedule"
            size="sm"
            fullWidth={false}
            icon={<Plus size={16} color="#FFFFFF" />}
            onPress={() => navigation.navigate('ScheduleMeeting')}
          />
        </View>
      </View>

      <ClayInput
        placeholder={t('home.searchMeetings')}
        value={search}
        onChangeText={val => {
          setSearch(val);
          setVisibleCount(PAGE_SIZE);
        }}
        leftIcon={<Search size={18} color={theme.colors.textMuted} />}
        containerStyle={styles.searchBox}
      />

      <View style={styles.tabsRow}>
        {tabs.map(tab => {
          const active = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                setActiveTab(tab.key);
                setVisibleCount(PAGE_SIZE);
              }}
              style={[
                styles.tabPill,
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
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.listPad}>
          <ClayCard><Skeleton height={20} width="60%" /><Skeleton height={14} width="80%" style={{ marginTop: 10 }} /></ClayCard>
          <ClayCard><Skeleton height={20} width="50%" /><Skeleton height={14} width="70%" style={{ marginTop: 10 }} /></ClayCard>
        </View>
      ) : (
        <FlatList
          data={paginated}
          keyExtractor={item => item.id}
          renderItem={renderMeeting}
          contentContainerStyle={styles.listPad}
          scrollEventThrottle={16}
          onScroll={tabScroll?.handleScroll}
          onEndReached={() => {
            if (visibleCount < filtered.length) {
              setVisibleCount(c => c + PAGE_SIZE);
            }
          }}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={theme.colors.primary} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={
                activeTab === 'recurring' ? (
                  <Repeat size={24} color={theme.colors.primary} />
                ) : (
                  <Video size={24} color={theme.colors.primary} />
                )
              }
              title={`No ${activeTab} meetings`}
              description="Create an instant room or schedule a new meeting to get started."
              actionLabel={t('home.schedule')}
              onAction={() => navigation.navigate('ScheduleMeeting')}
            />
          }
        />
      )}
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
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBox: {
    marginBottom: 12,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  tabPill: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  listPad: {
    paddingVertical: 8,
    paddingBottom: FLOATING_TAB_CLEARANCE,
    gap: 12,
  },
  card: {
    gap: 10,
  },
  hug: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  titleCol: {
    flex: 1,
    gap: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
});
