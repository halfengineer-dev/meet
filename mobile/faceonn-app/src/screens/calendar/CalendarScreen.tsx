import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useQuery } from '@tanstack/react-query';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Nav = StackNavigationProp<RootStackParamList>;
type ViewMode = 'month' | 'week' | 'day';

export function CalendarScreen() {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const navigation = useNavigation<Nav>();

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [cursorMonth, setCursorMonth] = useState(dayjs().startOf('month'));

  const { data: meetings = [], isRefetching, refetch } = useQuery({
    queryKey: ['meetings', 'all'],
    queryFn: () => meetingService.listMeetings(),
  });

  const meetingsByDay = useMemo(() => {
    const map = new Map<string, typeof meetings>();
    for (const m of meetings) {
      if (m.status === 'cancelled' || m.seriesStatus === 'cancelled') continue;
      const dayKey = dayjs(m.scheduledAt || m.createdAt).format('YYYY-MM-DD');
      const existing = map.get(dayKey) || [];
      existing.push(m);
      map.set(dayKey, existing);
    }
    return map;
  }, [meetings]);

  const monthDays = useMemo(() => {
    const startOfMonth = cursorMonth.startOf('month');
    const startOffset = startOfMonth.day();
    const daysInMonth = cursorMonth.daysInMonth();
    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = cursorMonth.date(d);
      cells.push({ dateKey: dt.format('YYYY-MM-DD'), dayNum: d });
    }
    return cells;
  }, [cursorMonth]);

  const weekDays = useMemo(() => {
    const anchor = dayjs(selectedDate);
    const start = anchor.startOf('week');
    return Array.from({ length: 7 }, (_, i) => start.add(i, 'day'));
  }, [selectedDate]);

  const selectedMeetings = meetingsByDay.get(selectedDate) || [];

  return (
    <ScreenContainer
      scroll
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}>
      <View style={styles.headerRow}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('tabs.calendar')}
        </Text>
        <ClayButton
          title="Schedule"
          size="sm"
          fullWidth={false}
          icon={<Plus size={16} color="#FFFFFF" />}
          onPress={() => navigation.navigate('ScheduleMeeting', { initialDate: selectedDate })}
        />
      </View>

      <View style={styles.modeRow}>
        {(['month', 'week', 'day'] as const).map(mode => {
          const active = viewMode === mode;
          return (
            <Pressable
              key={mode}
              onPress={() => setViewMode(mode)}
              style={[
                styles.modePill,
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
                {mode.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {viewMode === 'month' ? (
        <ClayCard elevated style={styles.calCard}>
          <View style={styles.monthHeader}>
            <Pressable onPress={() => setCursorMonth(m => m.subtract(1, 'month'))} hitSlop={10}>
              <ChevronLeft size={20} color={theme.colors.textPrimary} />
            </Pressable>
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              {cursorMonth.format('MMMM YYYY')}
            </Text>
            <Pressable onPress={() => setCursorMonth(m => m.add(1, 'month'))} hitSlop={10}>
              <ChevronRight size={20} color={theme.colors.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.weekLabels}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <Text
                key={`${d}-${i}`}
                style={[theme.typography.caption, { color: theme.colors.textMuted }, styles.weekLabel]}>
                {d}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {monthDays.map((cell, idx) => {
              if (!cell.dateKey) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }
              const isSelected = cell.dateKey === selectedDate;
              const count = meetingsByDay.get(cell.dateKey)?.length || 0;
              return (
                <Pressable
                  key={cell.dateKey}
                  onPress={() => setSelectedDate(cell.dateKey!)}
                  style={[
                    styles.dayCell,
                    isSelected && { backgroundColor: theme.colors.primary, borderRadius: 12 },
                  ]}>
                  <Text
                    style={[
                      theme.typography.bodySmallMedium,
                      { color: isSelected ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}>
                    {cell.dayNum}
                  </Text>
                  {count > 0 ? (
                    <View
                      style={[
                        styles.indicator,
                        { backgroundColor: isSelected ? '#FFFFFF' : theme.colors.primary },
                      ]}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ClayCard>
      ) : null}

      {viewMode === 'week' ? (
        <ClayCard elevated style={styles.calCard}>
          <View style={styles.weekStrip}>
            {weekDays.map(day => {
              const key = day.format('YYYY-MM-DD');
              const isSelected = key === selectedDate;
              const hasEvents = (meetingsByDay.get(key)?.length || 0) > 0;
              return (
                <Pressable
                  key={key}
                  onPress={() => setSelectedDate(key)}
                  style={[
                    styles.weekCol,
                    isSelected && { backgroundColor: theme.colors.primary, borderRadius: 12 },
                  ]}>
                  <Text
                    style={[
                      theme.typography.caption,
                      { color: isSelected ? '#FFFFFF' : theme.colors.textMuted },
                    ]}>
                    {day.format('ddd')}
                  </Text>
                  <Text
                    style={[
                      theme.typography.title,
                      { color: isSelected ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}>
                    {day.format('D')}
                  </Text>
                  {hasEvents ? (
                    <View
                      style={[
                        styles.indicator,
                        { backgroundColor: isSelected ? '#FFFFFF' : theme.colors.primary },
                      ]}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ClayCard>
      ) : null}

      <Text style={[theme.typography.label, { color: theme.colors.textMuted }, styles.agendaTitle]}>
        AGENDA FOR {dayjs(selectedDate).format('dddd, MMM D').toUpperCase()}
      </Text>

      {selectedMeetings.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon size={22} color={theme.colors.primary} />}
          title="No meetings on this date"
          description="Tap Schedule to book a meeting for this day."
          actionLabel="Schedule Meeting"
          onAction={() => navigation.navigate('ScheduleMeeting', { initialDate: selectedDate })}
        />
      ) : (
        <View style={styles.agendaList}>
          {selectedMeetings.map(m => (
            <ClayCard
              key={m.id}
              elevated
              onPress={() => navigation.navigate('MeetingDetails', { meetingId: m.id })}
              style={styles.agendaItem}>
              <View style={styles.agendaRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
                    {m.title}
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                    {dayjs(m.scheduledAt || m.createdAt).format('h:mm A')} • {m.durationMinutes} min •{' '}
                    {m.roomId}
                  </Text>
                </View>
                <Badge label={m.status.toUpperCase()} tone="primary" />
              </View>
            </ClayCard>
          ))}
        </View>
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
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  modePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  calCard: {
    marginBottom: 18,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  weekLabels: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekLabel: {
    width: '14.28%',
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekCol: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  indicator: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  agendaTitle: {
    marginBottom: 10,
  },
  agendaList: {
    gap: 10,
  },
  agendaItem: {
    paddingVertical: 14,
  },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
