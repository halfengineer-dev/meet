import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { SettingsCard } from '@/components/ui/SettingsPrimitives';
import { ClayButton } from '@/components/ui/ClayButton';
import { pageMorph } from '@/components/morph';
import { openAppSystemSettings, requestNotificationPermission } from '@/services/permissionsService';

type Props = StackScreenProps<RootStackParamList, 'NotificationSettings'>;

export function NotificationSettingsScreen({ navigation }: Props) {
  const { t } = useAppTranslation();
  const reminders = usePreferencesStore(state => state.notifReminders);
  const invitations = usePreferencesStore(state => state.notifInvitations);
  const updates = usePreferencesStore(state => state.notifUpdates);
  const account = usePreferencesStore(state => state.notifAccount);
  const setNotificationPref = usePreferencesStore(state => state.setNotificationPref);

  return (
    <ZoomedSubScreen
      title={t('profile.notificationSettings')}
      titleMorph={pageMorph('notificationSettings')}
      onBack={() => navigation.goBack()}>
      <SettingsCard padded>
        <View style={styles.list}>
          <PrefRow
            title="Meeting Reminders"
            desc="Notify 15 minutes before scheduled meetings start"
            value={reminders}
            onValueChange={v => setNotificationPref('reminders', v)}
          />
          <PrefRow
            title="Meeting Invitations"
            desc="Notify when someone invites you to a meeting"
            value={invitations}
            onValueChange={v => setNotificationPref('invitations', v)}
          />
          <PrefRow
            title="Schedule & Meeting Updates"
            desc="Notify when a meeting is rescheduled or cancelled"
            value={updates}
            onValueChange={v => setNotificationPref('updates', v)}
          />
          <PrefRow
            title="Account & Security Alerts"
            desc="Important sign-in and organization notices"
            value={account}
            onValueChange={v => setNotificationPref('account', v)}
          />
        </View>
      </SettingsCard>

      <SettingsCard padded>
        <View style={styles.list}>
          <ClayButton
            title="Request / Verify System Permission"
            variant="secondary"
            onPress={() => requestNotificationPermission().catch(() => {})}
          />
          <ClayButton
            title="Open System Notification Settings"
            variant="outline"
            onPress={() => openAppSystemSettings().catch(() => {})}
          />
        </View>
      </SettingsCard>
    </ZoomedSubScreen>
  );
}

function PrefRow({
  title,
  desc,
  value,
  onValueChange,
}: {
  title: string;
  desc: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>{title}</Text>
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>{desc}</Text>
      </View>
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  list: {
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
