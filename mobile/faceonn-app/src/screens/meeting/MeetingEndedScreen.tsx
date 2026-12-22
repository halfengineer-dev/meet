import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { CheckCircle2, Clock, Users } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'MeetingEnded'>;

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export function MeetingEndedScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const { roomId, title, durationSeconds, peakParticipants, endedReason, canRejoin } = route.params;

  const statusText =
    endedReason === 'ended_by_host'
      ? 'Ended by host'
      : endedReason === 'kicked'
        ? 'Removed from meeting'
        : endedReason === 'expired'
          ? 'Meeting expired'
          : 'You left the meeting';

  const brandTextColor = theme.mode === 'light' ? '#0C1B44' : theme.colors.textPrimary;

  return (
    <ScreenContainer scroll>
      {/* Top Faceonn Logo Header */}
      <View testID="meeting-ended-brand-header" style={styles.brandHeader}>
        <Image
          source={require('@/assets/images/faceonn-mark.png')}
          style={styles.brandLogo}
          resizeMode="contain"
          accessibilityLabel="Faceonn"
        />
        <Text style={[styles.brandName, { color: brandTextColor }]}>
          {t('common.appName')}
        </Text>
      </View>

      <ClayCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.primarySoft }]}>
          <CheckCircle2 size={36} color={theme.colors.primary} />
        </View>

        <Badge label={statusText.toUpperCase()} tone="info" />

        <Text style={[theme.typography.h1, styles.titleText, { color: theme.colors.textPrimary }]}>
          {t('conference.meetingEnded')}
        </Text>
        <Text style={[theme.typography.body, styles.subtitleText, { color: theme.colors.textSecondary }]}>
          {title} ({roomId})
        </Text>

        <View
          style={[
            styles.statsRow,
            { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border },
          ]}>
          <View style={styles.statCol}>
            <Clock size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              {formatDuration(durationSeconds)}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              {t('conference.duration')}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
          <View style={styles.statCol}>
            <Users size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              {peakParticipants}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              {t('common.participants')}
            </Text>
          </View>
        </View>

        <View style={styles.actions}>
          {canRejoin ? (
            <ClayButton
              title={t('conference.rejoin')}
              variant="secondary"
              size="lg"
              onPress={() => navigation.replace('WaitingRoom', { roomId })}
            />
          ) : null}
          <ClayButton
            title={user ? t('conference.returnDashboard') : 'Return Home'}
            size="lg"
            onPress={() =>
              navigation.reset({
                index: 0,
                routes: [{ name: user ? 'MainTabs' : 'Welcome' }],
              })
            }
          />
        </View>
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 16,
  },
  brandLogo: {
    width: 34,
    height: 26,
  },
  brandName: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  card: {
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  titleText: {
    textAlign: 'center',
  },
  subtitleText: {
    textAlign: 'center',
  },
  statsRow: {
    width: '100%',
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14,
    marginVertical: 10,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    width: 1,
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
});
