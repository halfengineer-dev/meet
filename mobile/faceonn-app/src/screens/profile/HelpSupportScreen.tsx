import React, { useState } from 'react';
import { Alert, Linking, Platform, Share, StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import DeviceInfo from 'react-native-device-info';
import { RootStackParamList } from '@/navigation/types';
import { supportService } from '@/api/supportService';
import { normalizeAxiosError } from '@/api/client';
import { getEnvConfig } from '@/config/env';
import { logger } from '@/utils/logger';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { SettingsCard } from '@/components/ui/SettingsPrimitives';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { Badge } from '@/components/ui/Badge';
import { pageMorph } from '@/components/morph';

type Props = StackScreenProps<RootStackParamList, 'HelpSupport'>;

const FAQS = [
  {
    q: 'Why am I in a waiting room before the meeting starts?',
    a: 'Faceonn protects scheduled meetings with host-in-room authorization. You enter automatically as soon as the host starts and joins the room.',
  },
  {
    q: 'Which languages are supported for live captions & translation?',
    a: 'Faceonn Whisper transcribes English, Hindi, Punjabi, Spanish, French, German, Italian, Portuguese, Russian, Arabic, and Japanese, with live subtitle translation via LibreTranslate.',
  },
  {
    q: 'How does screen sharing work on iOS and Android?',
    a: 'Android uses native MediaProjection foreground broadcasting, and iOS uses Apple ReplayKit screen broadcast extensions.',
  },
];

export function HelpSupportScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();
  const env = getEnvConfig();

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const ticketsQuery = useQuery({
    queryKey: ['support', 'tickets'],
    queryFn: () => supportService.listMyTickets(),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      supportService.createTicket({
        subject: subject.trim(),
        description: description.trim(),
        category: 'technical',
        priority: 'medium',
      }),
    onSuccess: ticket => {
      setSubject('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['support', 'tickets'] });
      Alert.alert('Ticket Submitted', `Support ticket ${ticket.ticketNumber} has been created.`);
    },
    onError: err => setError(normalizeAxiosError(err).message),
  });

  const handleShareDiagnostics = async () => {
    const payload = {
      appVersion: DeviceInfo.getVersion(),
      buildNumber: DeviceInfo.getBuildNumber(),
      platform: Platform.OS,
      systemVersion: DeviceInfo.getSystemVersion(),
      environment: env.env,
      logs: logger.getRedactedDiagnostics().slice(-25),
    };
    await Share.share({
      message: JSON.stringify(payload, null, 2),
    }).catch(() => {});
  };

  return (
    <ZoomedSubScreen
      title={t('profile.helpSupport')}
      titleMorph={pageMorph('helpSupport')}
      keyboardAware
      onBack={() => navigation.goBack()}>
      <SettingsCard padded>
        <View style={styles.card}>
          <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
            Frequently Asked Questions
          </Text>
          {FAQS.map(item => (
            <View key={item.q} style={styles.faqItem}>
              <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                {item.q}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
                {item.a}
              </Text>
            </View>
          ))}
        </View>
      </SettingsCard>

      <SettingsCard padded>
        <View style={styles.card}>
          <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
            {t('profile.reportIssue')}
          </Text>
          <ClayInput
            label="Subject"
            placeholder="Brief summary of the issue"
            value={subject}
            onChangeText={setSubject}
          />
          <ClayInput
            label="Details"
            placeholder="Describe what happened..."
            value={description}
            onChangeText={setDescription}
            multiline
          />
          {error ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
          ) : null}
          <ClayButton
            title="Submit Support Ticket"
            loading={submitMutation.isPending}
            onPress={() => {
              setError(null);
              if (!subject.trim() || !description.trim()) {
                setError('Please enter both a subject and details.');
                return;
              }
              submitMutation.mutate();
            }}
          />
          <ClayButton
            title={`Email ${env.supportEmail}`}
            variant="outline"
            onPress={() => Linking.openURL(`mailto:${env.supportEmail}`).catch(() => {})}
          />
        </View>
      </SettingsCard>

      {(ticketsQuery.data || []).length > 0 ? (
        <SettingsCard padded>
          <View style={styles.card}>
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              Your Recent Tickets
            </Text>
            {ticketsQuery.data?.map(tk => (
              <View key={tk.id} style={[styles.ticketRow, { borderColor: theme.colors.borderSubtle }]}>
                <View style={styles.flex}>
                  <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                    {tk.ticketNumber} • {tk.subject}
                  </Text>
                </View>
                <Badge label={tk.status.toUpperCase()} tone="info" />
              </View>
            ))}
          </View>
        </SettingsCard>
      ) : null}

      <SettingsCard padded>
        <View style={styles.card}>
          <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
            {t('profile.diagnostics')}
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
            Version {DeviceInfo.getVersion()} ({DeviceInfo.getBuildNumber()}) • All tokens and passwords are automatically redacted.
          </Text>
          <ClayButton
            title="Share Redacted Diagnostics"
            variant="secondary"
            onPress={handleShareDiagnostics}
          />
        </View>
      </SettingsCard>
    </ZoomedSubScreen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  card: {
    gap: 12,
  },
  faqItem: {
    gap: 4,
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
});
