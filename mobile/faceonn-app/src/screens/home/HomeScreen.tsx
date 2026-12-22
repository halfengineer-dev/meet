import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Lock,
  MonitorUp,
  Search,
  SquarePlus,
  Video,
} from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { notificationService } from '@/api/notificationService';
import { Meeting } from '@/api/types';
import { useAuthStore } from '@/store/useAuthStore';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { ClayButton } from '@/components/ui/ClayButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { ME_AVATAR, meetingMorph, Morph, ZoomLink } from '@/components/morph';
import {
  FLOATING_TAB_CLEARANCE,
  useOptionalTabBarScroll,
} from '@/components/navigation/TabBarScrollContext';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { buildMeetingShareUrl } from '@/utils/deepLink';

type Nav = StackNavigationProp<RootStackParamList>;

function formatMeetingId(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly.length === 10 && raw === digitsOnly) {
    return `${digitsOnly.slice(0, 3)} ${digitsOnly.slice(3, 6)} ${digitsOnly.slice(6)}`;
  }
  if (digitsOnly.length === 9 && raw === digitsOnly) {
    return `${digitsOnly.slice(0, 3)} ${digitsOnly.slice(3, 6)} ${digitsOnly.slice(6)}`;
  }
  return raw;
}

function formatTimeRange(meeting: Meeting): string {
  if (!meeting.scheduledAt) {
    const mins = meeting.durationMinutes || 60;
    if (meeting.startedAt) {
      return `Started ${dayjs(meeting.startedAt).format('h:mm A')} • ${mins} min`;
    }
    if (meeting.status === 'active') {
      return `Live now • ${mins} min`;
    }
    if (meeting.createdAt) {
      return `${dayjs(meeting.createdAt).format('MMM D, h:mm A')} • ${mins} min`;
    }
    return `${mins} min`;
  }
  const start = dayjs(meeting.scheduledAt);
  const end = start.add(meeting.durationMinutes || 45, 'minute');
  const range = `${start.format('h:mm A')} - ${end.format('h:mm A')}`;
  if (start.isSame(dayjs(), 'day')) {
    return range;
  }
  return `${start.format('ddd, MMM D')} • ${range}`;
}

export function HomeScreen() {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const navigation = useNavigation<Nav>();
  const user = useAuthStore(state => state.user);
  const tabScroll = useOptionalTabBarScroll();

  const [copiedPmi, setCopiedPmi] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const upcomingQuery = useQuery({
    queryKey: ['meetings', 'upcoming'],
    queryFn: () => meetingService.listUpcomingMeetings(),
  });

  const pastQuery = useQuery({
    queryKey: ['meetings', 'past'],
    queryFn: () => meetingService.listPastMeetings(),
  });

  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationService.listNotifications(),
  });

  const upcomingMeetings = useMemo(() => upcomingQuery.data || [], [upcomingQuery.data]);
  const primaryMeeting: Meeting | undefined = upcomingMeetings[0];
  const secondaryMeetings = upcomingMeetings.slice(1, 3);
  const recentMeetings = (pastQuery.data || []).slice(0, 3);
  const unreadCount = notifQuery.data?.unreadCount || 0;
  const isRefreshing = upcomingQuery.isRefetching || pastQuery.isRefetching || notifQuery.isRefetching;

  const handleRefresh = () => {
    upcomingQuery.refetch();
    pastQuery.refetch();
    notifQuery.refetch();
  };

  const handleCopyPmi = () => {
    if (!user?.pmi) {
      navigation.navigate('StartInstantMeeting');
      return;
    }
    const url = buildMeetingShareUrl(user.pmi);
    Clipboard.setString(url);
    setCopiedPmi(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopiedPmi(false), 2000);
  };

  const brandTextColor = theme.mode === 'light' ? '#0C1B44' : theme.colors.textPrimary;
  const primaryActionShadow = theme.isAmoled ? undefined : theme.shadows.clayButton;

  return (
    <ScreenContainer contentContainerStyle={styles.screenRoot}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={tabScroll?.handleScroll}
        contentContainerStyle={[
          styles.scrollContent,
          { maxWidth: theme.sizes.maxContentWidth },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.colors.primary}
          />
        }>
        {/* Top Brand Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image
              source={require('@/assets/images/faceonn-mark.png')}
              style={styles.brandMark}
              resizeMode="contain"
              accessibilityLabel="Faceonn"
            />
            <Text style={[styles.brandName, { color: brandTextColor }]}>
              {t('common.appName')}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.searchMeetings')}
              onPress={() => navigation.navigate('MeetingSearch')}
              style={({ pressed }) => [
                styles.headerIconBtn,
                pressed && { backgroundColor: theme.colors.surfacePressed },
              ]}>
              <Search size={21} color={theme.colors.textPrimary} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.notifications')}
              onPress={() => navigation.navigate('Notifications')}
              style={({ pressed }) => [
                styles.headerIconBtn,
                pressed && { backgroundColor: theme.colors.surfacePressed },
              ]}>
              <Bell size={21} color={theme.colors.textPrimary} />
              {unreadCount > 0 ? (
                <View
                  style={[
                    styles.notifDot,
                    {
                      backgroundColor: theme.colors.primary,
                      borderColor: theme.colors.background,
                    },
                  ]}
                />
              ) : null}
            </Pressable>

            <ZoomLink
              accessibilityLabel={t('tabs.profile')}
              morphIds={[ME_AVATAR]}
              onPress={() => navigation.navigate('Profile')}
              style={styles.avatarWrap}>
              <Morph id={ME_AVATAR} role="source" style={styles.hug}>
                <Avatar
                  name={user?.name}
                  email={user?.email}
                  avatarUrl={user?.avatarUrl}
                  size={34}
                />
              </Morph>
              <View
                style={[
                  styles.onlineDot,
                  {
                    backgroundColor: theme.colors.success,
                    borderColor: theme.colors.background,
                  },
                ]}
              />
            </ZoomLink>
          </View>
        </View>

        {/* Search Pill */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.searchPlaceholder')}
          onPress={() => navigation.navigate('MeetingSearch')}
          style={({ pressed }) => [
            styles.searchPill,
            {
              backgroundColor: theme.colors.searchBg,
              borderColor: theme.isAmoled ? theme.colors.border : theme.colors.borderSubtle,
            },
            pressed && { backgroundColor: theme.colors.surfacePressed },
          ]}>
          <Search size={17} color={theme.colors.textMuted} />
          <Text
            numberOfLines={1}
            style={[
              theme.typography.bodySmall,
              styles.searchPlaceholder,
              { color: theme.colors.textMuted },
            ]}>
            {t('home.searchPlaceholder')}
          </Text>
        </Pressable>

        {/* 4 Quick Action Tiles */}
        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.newMeeting')}
            onPress={() => navigation.navigate('StartInstantMeeting')}
            style={({ pressed }) => [
              styles.actionItem,
              pressed && styles.actionPressed,
            ]}>
            <View style={[styles.primaryTileBox, primaryActionShadow]}>
              <View style={styles.primaryTileClip}>
                <Svg style={StyleSheet.absoluteFill} viewBox="0 0 64 64">
                  <Defs>
                    <LinearGradient id="newMeetingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <Stop offset="0%" stopColor="#3B8CFF" />
                      <Stop offset="100%" stopColor="#1449D8" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="64" height="64" rx="18" fill="url(#newMeetingGrad)" />
                </Svg>
                <Video size={26} color="#FFFFFF" fill="#FFFFFF" />
              </View>
              <View
                style={[
                  styles.tileCornerDot,
                  {
                    backgroundColor: theme.mode === 'dark' ? '#60A5FA' : '#94A3B8',
                    borderColor: theme.colors.background,
                  },
                ]}
              />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.actionLabel, { color: theme.colors.textPrimary }]}>
              {t('home.newMeeting')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.joinMeeting')}
            onPress={() => navigation.navigate('JoinMeeting')}
            style={({ pressed }) => [
              styles.actionItem,
              pressed && styles.actionPressed,
            ]}>
            <View
              style={[
                styles.softTileBox,
                {
                  backgroundColor: theme.colors.actionSoft,
                  borderColor: theme.colors.actionBorder,
                },
              ]}>
              <SquarePlus size={25} color={theme.colors.primary} strokeWidth={1.8} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.actionLabel, { color: theme.colors.textPrimary }]}>
              {t('home.joinMeeting')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.schedule')}
            onPress={() => navigation.navigate('ScheduleMeeting')}
            style={({ pressed }) => [
              styles.actionItem,
              pressed && styles.actionPressed,
            ]}>
            <View
              style={[
                styles.softTileBox,
                {
                  backgroundColor: theme.colors.actionSoft,
                  borderColor: theme.colors.actionBorder,
                },
              ]}>
              <Calendar size={24} color={theme.colors.primary} strokeWidth={1.8} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.actionLabel, { color: theme.colors.textPrimary }]}>
              {t('home.schedule')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.shareScreen')}
            onPress={() =>
              navigation.navigate('StartInstantMeeting', {
                initialTitle: 'Screen Share Meeting',
              })
            }
            style={({ pressed }) => [
              styles.actionItem,
              pressed && styles.actionPressed,
            ]}>
            <View
              style={[
                styles.softTileBox,
                {
                  backgroundColor: theme.colors.actionSoft,
                  borderColor: theme.colors.actionBorder,
                },
              ]}>
              <MonitorUp size={24} color={theme.colors.primary} strokeWidth={1.8} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.actionLabel, { color: theme.colors.textPrimary }]}>
              {t('home.shareScreen')}
            </Text>
          </Pressable>
        </View>

        {/* Upcoming Meetings Section */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            {t('home.upcomingMeetings')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('MainTabs', { screen: 'MeetingsTab' })}>
            <Text style={[styles.seeAllText, { color: theme.colors.primary }]}>
              {t('home.seeAll')}
            </Text>
          </Pressable>
        </View>

        {upcomingQuery.isLoading ? (
          <View
            style={[
              styles.featuredCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
              theme.shadows.clayCard,
            ]}>
            <Skeleton height={20} width="68%" />
            <Skeleton height={14} width="48%" style={styles.skeletonMid} />
            <Skeleton height={14} width="38%" style={styles.skeletonSub} />
            <Skeleton height={36} width={96} style={styles.skeletonBtn} />
          </View>
        ) : primaryMeeting ? (
          <View style={styles.upcomingStack}>
            {/* Featured Upcoming Card */}
            <ZoomLink
              morphIds={[
                meetingMorph(primaryMeeting.id, 'title'),
                meetingMorph(primaryMeeting.id, 'meta'),
              ]}
              onPress={() =>
                navigation.navigate('MeetingDetails', { meetingId: primaryMeeting.id })
              }
              style={({ pressed }) => [
                styles.featuredCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
                theme.shadows.clayCard,
                pressed && styles.cardPressed,
              ]}>
              <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
                <Defs>
                  <LinearGradient id="featuredCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor={theme.colors.cardGradientStart} />
                    <Stop offset="100%" stopColor={theme.colors.cardGradientEnd} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100" height="100" fill="url(#featuredCardGrad)" />
              </Svg>

              <Morph id={meetingMorph(primaryMeeting.id, 'title')} role="source" style={styles.hug}>
                <Text
                  numberOfLines={2}
                  style={[styles.featuredTitle, { color: theme.colors.textPrimary }]}>
                  {primaryMeeting.title}
                </Text>
              </Morph>

              <Morph id={meetingMorph(primaryMeeting.id, 'meta')} role="source" style={styles.hug}>
                <Text style={[styles.featuredMeta, { color: theme.colors.textSecondary }]}>
                  {formatTimeRange(primaryMeeting)}
                </Text>
              </Morph>

              <Text style={[styles.featuredMeta, { color: theme.colors.textMuted }]}>
                ID: {formatMeetingId(primaryMeeting.roomId)}
              </Text>

              <View style={styles.featuredFooter}>
                <View style={styles.featuredInfoRow}>
                  <Avatar
                    name={user?.name}
                    email={user?.email}
                    avatarUrl={user?.avatarUrl}
                    size={30}
                  />
                  <Badge
                    label={
                      primaryMeeting.status === 'active'
                        ? 'LIVE NOW'
                        : primaryMeeting.meetingType === 'recurring'
                          ? 'RECURRING'
                          : primaryMeeting.meetingType === 'instant'
                            ? 'INSTANT'
                            : 'SCHEDULED'
                    }
                    tone={primaryMeeting.status === 'active' ? 'success' : 'primary'}
                  />
                  {primaryMeeting.hasPasscode ? (
                    <View
                      style={[
                        styles.lockPill,
                        {
                          backgroundColor: theme.colors.surfaceElevated,
                          borderColor: theme.colors.border,
                        },
                      ]}>
                      <Lock size={12} color={theme.colors.textSecondary} />
                    </View>
                  ) : null}
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('common.join')} ${primaryMeeting.title}`}
                  onPress={() =>
                    navigation.navigate('WaitingRoom', { roomId: primaryMeeting.roomId })
                  }
                  style={({ pressed }) => [
                    styles.joinPillBtn,
                    { backgroundColor: theme.colors.primary },
                    !theme.isAmoled && theme.shadows.clayButton,
                    pressed && styles.actionPressed,
                  ]}>
                  <Text style={styles.joinPillText}>{t('common.join')}</Text>
                </Pressable>
              </View>
            </ZoomLink>

            {/* Secondary Upcoming Cards */}
            {secondaryMeetings.map(meeting => {
              const isOwner = Boolean(user?.id && meeting.ownerId === user.id);
              const titleId = meetingMorph(meeting.id, 'title');
              const metaId = meetingMorph(meeting.id, 'meta');
              return (
                <ZoomLink
                  key={meeting.id}
                  morphIds={[titleId, metaId]}
                  onPress={() => navigation.navigate('MeetingDetails', { meetingId: meeting.id })}
                  style={({ pressed }) => [
                    styles.compactCard,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                    theme.shadows.claySoft,
                    pressed && { backgroundColor: theme.colors.surfacePressed },
                  ]}>
                  <View style={styles.compactInfo}>
                    <Morph id={titleId} role="source" style={styles.hug}>
                      <Text
                        numberOfLines={1}
                        style={[styles.compactTitle, { color: theme.colors.textPrimary }]}>
                        {meeting.title}
                      </Text>
                    </Morph>
                    <Morph id={metaId} role="source" style={styles.hug}>
                      <View style={styles.compactMetaRow}>
                        <Clock size={13} color={theme.colors.textMuted} />
                        <Text
                          numberOfLines={1}
                          style={[styles.compactSub, { color: theme.colors.textSecondary }]}>
                          {formatTimeRange(meeting)} • {formatMeetingId(meeting.roomId)}
                        </Text>
                      </View>
                    </Morph>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      navigation.navigate('WaitingRoom', { roomId: meeting.roomId })
                    }
                    hitSlop={10}
                    style={({ pressed }) => [
                      styles.compactActionBtn,
                      pressed && styles.actionPressed,
                    ]}>
                    <Text style={[styles.compactActionText, { color: theme.colors.primary }]}>
                      {isOwner ? t('common.start') : t('common.join')}
                    </Text>
                  </Pressable>
                </ZoomLink>
              );
            })}
          </View>
        ) : (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
              theme.shadows.claySoft,
            ]}>
            <View style={[styles.emptyIconBox, { backgroundColor: theme.colors.actionSoft }]}>
              <CalendarPlus size={22} color={theme.colors.primary} />
            </View>
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              {t('home.noUpcoming')}
            </Text>
            <Text
              style={[
                theme.typography.bodySmall,
                styles.emptyDesc,
                { color: theme.colors.textMuted },
              ]}>
              {t('home.noUpcomingDesc')}
            </Text>
            <ClayButton
              title={t('home.schedule')}
              size="sm"
              fullWidth={false}
              style={styles.emptyBtn}
              onPress={() => navigation.navigate('ScheduleMeeting')}
            />
          </View>
        )}

        {/* Recent Meetings (compact below fold when available) */}
        {recentMeetings.length > 0 ? (
          <View style={styles.recentSection}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.recentHeading, { color: theme.colors.textMuted }]}>
                {t('home.recentMeetings').toUpperCase()}
              </Text>
            </View>
            <View style={styles.recentList}>
              {recentMeetings.map(meeting => {
                const titleId = meetingMorph(meeting.id, 'title');
                const metaId = meetingMorph(meeting.id, 'meta');
                return (
                  <ZoomLink
                    key={meeting.id}
                    morphIds={[titleId, metaId]}
                    onPress={() => navigation.navigate('MeetingDetails', { meetingId: meeting.id })}
                    style={({ pressed }) => [
                      styles.compactCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                      },
                      pressed && { backgroundColor: theme.colors.surfacePressed },
                    ]}>
                    <View style={styles.compactInfo}>
                      <Morph id={titleId} role="source" style={styles.hug}>
                        <Text
                          numberOfLines={1}
                          style={[theme.typography.bodyMedium, { color: theme.colors.textPrimary }]}>
                          {meeting.title}
                        </Text>
                      </Morph>
                      <Morph id={metaId} role="source" style={styles.hug}>
                        <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                          {dayjs(meeting.endedAt || meeting.scheduledAt || meeting.createdAt).format(
                            'MMM D, h:mm A',
                          )}{' '}
                          • {formatMeetingId(meeting.roomId)}
                        </Text>
                      </Morph>
                    </View>
                    <Badge label={meeting.status.toUpperCase()} tone="neutral" />
                  </ZoomLink>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Personal Meeting Room Strip */}
        <View
          style={[
            styles.pmiBar,
            {
              backgroundColor: theme.colors.footerStripBg,
              borderColor: theme.colors.border,
            },
          ]}>
          <Text
            numberOfLines={1}
            style={[styles.pmiText, { color: theme.colors.textSecondary }]}>
            {t('home.personalRoomPrefix')}{' '}
            <Text style={[styles.pmiIdText, { color: theme.colors.textPrimary }]}>
              {user?.pmi ? `ID ${formatMeetingId(user.pmi)}` : 'Instant Room'}
            </Text>
            <Text style={{ color: theme.colors.textMuted }}> • </Text>
            <Text
              onPress={handleCopyPmi}
              accessibilityRole="button"
              style={[
                styles.pmiLink,
                { color: copiedPmi ? theme.colors.success : theme.colors.primary },
              ]}>
              {user?.pmi
                ? copiedPmi
                  ? t('home.linkCopied')
                  : t('home.copyLink')
                : t('common.start')}
            </Text>
          </Text>
          {copiedPmi ? <Check size={14} color={theme.colors.success} /> : null}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    paddingHorizontal: 0,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: FLOATING_TAB_CLEARANCE,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandMark: {
    width: 30,
    height: 23,
  },
  brandName: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    end: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  avatarWrap: {
    marginStart: 2,
  },
  hug: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  onlineDot: {
    position: 'absolute',
    bottom: -1,
    end: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
    marginBottom: 20,
  },
  searchPlaceholder: {
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 26,
  },
  actionItem: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  actionPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  primaryTileBox: {
    width: 62,
    height: 62,
    borderRadius: 18,
  },
  primaryTileClip: {
    width: 62,
    height: 62,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileCornerDot: {
    position: 'absolute',
    top: -3,
    end: -3,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 2,
  },
  softTileBox: {
    width: 62,
    height: 62,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  upcomingStack: {
    gap: 12,
  },
  featuredCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    overflow: 'hidden',
  },
  cardPressed: {
    transform: [{ scale: 0.99 }],
  },
  featuredTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  featuredMeta: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  featuredFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 12,
  },
  featuredInfoRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lockPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinPillBtn: {
    height: 36,
    minWidth: 82,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinPillText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  compactCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  compactInfo: {
    flex: 1,
    gap: 4,
  },
  compactTitle: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  compactMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
  },
  compactSub: {
    fontSize: 13,
    flexShrink: 1,
  },
  compactActionBtn: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  compactActionText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyDesc: {
    textAlign: 'center',
    maxWidth: 280,
  },
  emptyBtn: {
    marginTop: 6,
  },
  recentSection: {
    marginTop: 22,
  },
  recentHeading: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  recentList: {
    gap: 10,
  },
  pmiBar: {
    width: '100%',
    marginTop: 22,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pmiText: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  pmiIdText: {
    fontWeight: '600',
  },
  pmiLink: {
    fontWeight: '600',
  },
  skeletonMid: {
    marginTop: 10,
  },
  skeletonSub: {
    marginTop: 6,
  },
  skeletonBtn: {
    marginTop: 18,
    alignSelf: 'flex-end',
    borderRadius: 10,
  },
});
