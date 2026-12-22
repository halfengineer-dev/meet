import React from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Calendar, CheckCheck, Info, Mail } from 'lucide-react-native';
import dayjs from 'dayjs';
import { RootStackParamList } from '@/navigation/types';
import { notificationService } from '@/api/notificationService';
import { UserNotification } from '@/api/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'Notifications'>;

export function NotificationsScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationService.listNotifications(),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationService.markAsRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: async () => {
      const ids = (data?.notifications || []).filter(n => !n.isRead).map(n => n.id);
      if (ids.length > 0) {
        await notificationService.markAllAsRead();
        for (const id of ids) {
          await notificationService.markAsRead(id).catch(() => {});
        }
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const handleTap = (item: UserNotification) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    if (item.type === 'invitation') {
      navigation.navigate('Invitations');
    } else if (item.meetingId) {
      navigation.navigate('MeetingDetails', { meetingId: item.meetingId });
    }
  };

  const renderIcon = (type: UserNotification['type']) => {
    if (type === 'invitation') return <Mail size={18} color={theme.colors.primary} />;
    if (type === 'meeting_reminder') return <Calendar size={18} color={theme.colors.success} />;
    return <Info size={18} color={theme.colors.info} />;
  };

  return (
    <ScreenContainer
      header={
        <HeaderBar
          title={t('home.notifications')}
          onBack={() => navigation.goBack()}
          rightElement={
            (data?.unreadCount || 0) > 0 ? (
              <ClayButton
                title="Read all"
                size="sm"
                variant="ghost"
                fullWidth={false}
                icon={<CheckCheck size={16} color={theme.colors.primary} />}
                onPress={() => markAllMutation.mutate()}
              />
            ) : undefined
          }
        />
      }>
      {isLoading ? (
        <View style={styles.listPad}>
          <ClayCard><Skeleton height={18} width="70%" /><Skeleton height={14} width="90%" style={{ marginTop: 8 }} /></ClayCard>
          <ClayCard><Skeleton height={18} width="60%" /><Skeleton height={14} width="80%" style={{ marginTop: 8 }} /></ClayCard>
        </View>
      ) : (
        <FlatList
          data={data?.notifications || []}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listPad}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={theme.colors.primary} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={<Bell size={24} color={theme.colors.primary} />}
              title="No notifications"
              description="Meeting reminders, invitations, and announcements will appear here."
            />
          }
          renderItem={({ item }) => (
            <ClayCard
              elevated={!item.isRead}
              onPress={() => handleTap(item)}
              style={[
                styles.itemCard,
                !item.isRead && { borderColor: theme.colors.primary + '55' },
              ]}>
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
                  {renderIcon(item.type)}
                </View>
                <View style={styles.body}>
                  <View style={styles.titleRow}>
                    <Text
                      numberOfLines={1}
                      style={[theme.typography.title, { color: theme.colors.textPrimary, flex: 1 }]}>
                      {item.title}
                    </Text>
                    {!item.isRead ? (
                      <View style={[styles.dot, { backgroundColor: theme.colors.primary }]} />
                    ) : null}
                  </View>
                  <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                    {item.message}
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                    {dayjs(item.createdAt).format('MMM D, h:mm A')}
                  </Text>
                </View>
              </View>
            </ClayCard>
          )}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  listPad: {
    paddingVertical: 14,
    gap: 10,
  },
  itemCard: {
    paddingVertical: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
