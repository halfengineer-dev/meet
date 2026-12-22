import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Calendar, Clock, Globe, Lock, Repeat, Users } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { meetingService } from '@/api/meetingService';
import { normalizeAxiosError } from '@/api/client';
import { RecurrenceType, UserSearchResult } from '@/api/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayInput } from '@/components/ui/ClayInput';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'ScheduleMeeting'>;

const DURATIONS = [15, 30, 45, 60, 90, 120];
const RECURRENCES: Array<{ key: RecurrenceType; label: string }> = [
  { key: 'none', label: 'Does not repeat' },
  { key: 'daily', label: 'Daily' },
  { key: 'weekdays', label: 'Weekdays' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];
const WEEKDAYS = [
  { code: 'MO', label: 'Mon' },
  { code: 'TU', label: 'Tue' },
  { code: 'WE', label: 'Wed' },
  { code: 'TH', label: 'Thu' },
  { code: 'FR', label: 'Fri' },
  { code: 'SA', label: 'Sat' },
  { code: 'SU', label: 'Sun' },
];

export function ScheduleMeetingScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const qc = useQueryClient();

  const detectedTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    [],
  );

  const initialDate = route.params?.initialDate || dayjs().add(1, 'hour').format('YYYY-MM-DD');
  const initialTime = dayjs().add(1, 'hour').startOf('hour').format('HH:mm');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState(initialDate);
  const [timeStr, setTimeStr] = useState(initialTime);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [timezone, setTimezone] = useState(detectedTz);
  const [passcode, setPasscode] = useState('');
  const [usePMI, setUsePMI] = useState(false);

  // Recurrence
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('none');
  const [recurrenceInterval, setRecurrenceInterval] = useState('1');
  const [selectedDays, setSelectedDays] = useState<string[]>(['MO']);
  const [recurrenceEndType, setRecurrenceEndType] = useState<'never' | 'date' | 'count'>('count');
  const [recurrenceCount, setRecurrenceCount] = useState('5');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(
    dayjs().add(30, 'day').format('YYYY-MM-DD'),
  );

  // Options
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(true);
  const [joinBeforeHost, setJoinBeforeHost] = useState(false);
  const [muteOnEntry, setMuteOnEntry] = useState(false);
  const [allowChat, setAllowChat] = useState(true);
  const [allowScreenSharing, setAllowScreenSharing] = useState(true);
  const [requireAuthentication, setRequireAuthentication] = useState(false);

  // Invitees & Alt Hosts
  const [inviteeInput, setInviteeInput] = useState('');
  const [altHostQuery, setAltHostQuery] = useState('');
  const [altHostResults, setAltHostResults] = useState<UserSearchResult[]>([]);
  const [selectedAltHosts, setSelectedAltHosts] = useState<UserSearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const scheduleMutation = useMutation({
    mutationFn: () => {
      const iso = new Date(`${dateStr.trim()}T${timeStr.trim()}:00`).toISOString();
      const invitees = inviteeInput
        .split(/[\s,;]+/)
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);

      return meetingService.scheduleMeeting({
        title: title.trim(),
        description: description.trim() || undefined,
        scheduledAt: iso,
        durationMinutes,
        timezone: timezone.trim() || 'UTC',
        usePersonalMeetingId: usePMI,
        passcode: passcode.trim() || undefined,
        waitingRoomEnabled,
        joinBeforeHost,
        muteOnEntry,
        allowChat,
        allowScreenSharing,
        requireAuthentication,
        recurrenceType,
        recurrenceInterval: Math.max(1, Number(recurrenceInterval) || 1),
        recurrenceDaysOfWeek: recurrenceType === 'weekly' ? selectedDays : undefined,
        recurrenceEndType: recurrenceType === 'none' ? 'never' : recurrenceEndType,
        recurrenceCount:
          recurrenceType !== 'none' && recurrenceEndType === 'count'
            ? Math.max(1, Number(recurrenceCount) || 5)
            : undefined,
        recurrenceEndDate:
          recurrenceType !== 'none' && recurrenceEndType === 'date' ? recurrenceEndDate : undefined,
        alternativeHostIds: selectedAltHosts.map(u => u.id),
        invitees: invitees.length > 0 ? invitees : undefined,
      });
    },
    onSuccess: res => {
      qc.invalidateQueries({ queryKey: ['meetings'] });
      navigation.replace('MeetingCreated', {
        meetingId: res.meeting.id,
        invitationText: res.invitationText,
        roomUrl: res.roomUrl,
      });
    },
    onError: err => {
      setError(normalizeAxiosError(err).message);
    },
  });

  const handleSearchAltHosts = async (q: string) => {
    setAltHostQuery(q);
    if (q.trim().length < 2) {
      setAltHostResults([]);
      return;
    }
    try {
      const users = await meetingService.searchUsers(q.trim());
      setAltHostResults(users);
    } catch {
      setAltHostResults([]);
    }
  };

  const toggleDay = (code: string) => {
    setSelectedDays(prev =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter(d => d !== code)
          : prev
        : [...prev, code],
    );
  };

  const handleSubmit = () => {
    setError(null);
    if (!title.trim()) {
      setError('Meeting title is required.');
      return;
    }
    const parsed = new Date(`${dateStr.trim()}T${timeStr.trim()}:00`);
    if (Number.isNaN(parsed.getTime())) {
      setError('Enter a valid date (YYYY-MM-DD) and time (HH:MM).');
      return;
    }
    scheduleMutation.mutate();
  };

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('meetings.scheduleTitle')} onBack={() => navigation.goBack()} />}>
      <View style={styles.section}>
        <ClayCard elevated style={styles.card}>
          <ClayInput
            label={t('meetings.meetingTitle')}
            placeholder="Quarterly Product Review"
            value={title}
            onChangeText={setTitle}
          />
          <ClayInput
            label={t('meetings.description')}
            placeholder="Agenda or notes (optional)"
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <View style={styles.row2}>
            <ClayInput
              label="Date (YYYY-MM-DD)"
              value={dateStr}
              onChangeText={setDateStr}
              containerStyle={{ flex: 1 }}
              leftIcon={<Calendar size={16} color={theme.colors.textMuted} />}
            />
            <ClayInput
              label="Time (HH:MM)"
              value={timeStr}
              onChangeText={setTimeStr}
              containerStyle={{ flex: 1 }}
              leftIcon={<Clock size={16} color={theme.colors.textMuted} />}
            />
          </View>

          <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textSecondary }]}>
            {t('meetings.duration')}
          </Text>
          <View style={styles.chipsWrap}>
            {DURATIONS.map(d => {
              const active = d === durationMinutes;
              return (
                <Pressable
                  key={d}
                  onPress={() => setDurationMinutes(d)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                    },
                  ]}>
                  <Text style={[theme.typography.caption, { color: active ? '#FFFFFF' : theme.colors.textPrimary }]}>
                    {d}m
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ClayInput
            label={t('meetings.timezone')}
            value={timezone}
            onChangeText={setTimezone}
            leftIcon={<Globe size={16} color={theme.colors.textMuted} />}
          />
        </ClayCard>

        <ClayCard elevated style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Repeat size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
              {t('meetings.recurrence')}
            </Text>
          </View>
          <View style={styles.chipsWrap}>
            {RECURRENCES.map(r => {
              const active = r.key === recurrenceType;
              return (
                <Pressable
                  key={r.key}
                  onPress={() => setRecurrenceType(r.key)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                    },
                  ]}>
                  <Text style={[theme.typography.caption, { color: active ? '#FFFFFF' : theme.colors.textPrimary }]}>
                    {r.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {recurrenceType !== 'none' ? (
            <View style={styles.recurrenceExtra}>
              <ClayInput
                label="Repeat Every (Interval)"
                keyboardType="number-pad"
                value={recurrenceInterval}
                onChangeText={setRecurrenceInterval}
              />

              {recurrenceType === 'weekly' ? (
                <View style={styles.chipsWrap}>
                  {WEEKDAYS.map(w => {
                    const active = selectedDays.includes(w.code);
                    return (
                      <Pressable
                        key={w.code}
                        onPress={() => toggleDay(w.code)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                            borderColor: active ? theme.colors.primary : theme.colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            theme.typography.caption,
                            { color: active ? '#FFFFFF' : theme.colors.textPrimary },
                          ]}>
                          {w.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.chipsWrap}>
                {(['count', 'date', 'never'] as const).map(endKey => {
                  const active = recurrenceEndType === endKey;
                  return (
                    <Pressable
                      key={endKey}
                      onPress={() => setRecurrenceEndType(endKey)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                          borderColor: active ? theme.colors.primary : theme.colors.border,
                        },
                      ]}>
                      <Text
                        style={[
                          theme.typography.caption,
                          { color: active ? '#FFFFFF' : theme.colors.textPrimary },
                        ]}>
                        {endKey === 'count' ? 'After occurrences' : endKey === 'date' ? 'End by date' : 'Rolling window'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {recurrenceEndType === 'count' ? (
                <ClayInput
                  label="Number of Occurrences"
                  keyboardType="number-pad"
                  value={recurrenceCount}
                  onChangeText={setRecurrenceCount}
                />
              ) : null}

              {recurrenceEndType === 'date' ? (
                <ClayInput
                  label="End Date (YYYY-MM-DD)"
                  value={recurrenceEndDate}
                  onChangeText={setRecurrenceEndDate}
                />
              ) : null}
            </View>
          ) : null}
        </ClayCard>

        <ClayCard elevated style={styles.card}>
          <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
            Security & Meeting Options
          </Text>

          <ClayInput
            label="Passcode (optional)"
            placeholder="Leave empty for no passcode"
            value={passcode}
            onChangeText={setPasscode}
            leftIcon={<Lock size={16} color={theme.colors.textMuted} />}
          />

          <ToggleRow label="Use Personal Meeting ID (PMI)" value={usePMI} onValueChange={setUsePMI} />
          <ToggleRow label={t('meetings.waitingRoom')} value={waitingRoomEnabled} onValueChange={setWaitingRoomEnabled} />
          <ToggleRow label={t('meetings.joinBeforeHost')} value={joinBeforeHost} onValueChange={setJoinBeforeHost} />
          <ToggleRow label={t('meetings.muteOnEntry')} value={muteOnEntry} onValueChange={setMuteOnEntry} />
          <ToggleRow label={t('meetings.allowChat')} value={allowChat} onValueChange={setAllowChat} />
          <ToggleRow label={t('meetings.allowScreenShare')} value={allowScreenSharing} onValueChange={setAllowScreenSharing} />
          <ToggleRow label={t('meetings.requireAuth')} value={requireAuthentication} onValueChange={setRequireAuthentication} />
        </ClayCard>

        <ClayCard elevated style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Users size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>
              Participants & Alternative Hosts
            </Text>
          </View>

          <ClayInput
            label="Invitees (comma-separated emails)"
            placeholder="alice@company.com, bob@company.com"
            autoCapitalize="none"
            value={inviteeInput}
            onChangeText={setInviteeInput}
          />

          <ClayInput
            label={t('meetings.alternativeHosts')}
            placeholder="Search registered Faceonn users..."
            value={altHostQuery}
            onChangeText={handleSearchAltHosts}
          />

          {altHostResults.length > 0 ? (
            <View style={styles.searchResults}>
              {altHostResults.map(u => {
                const already = selectedAltHosts.some(s => s.id === u.id);
                return (
                  <Pressable
                    key={u.id}
                    onPress={() => {
                      if (!already) {
                        setSelectedAltHosts(prev => [...prev, u]);
                      }
                      setAltHostQuery('');
                      setAltHostResults([]);
                    }}
                    style={[styles.resultItem, { borderColor: theme.colors.border }]}>
                    <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textPrimary }]}>
                      {u.name || u.email}
                    </Text>
                    <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                      {u.email}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {selectedAltHosts.length > 0 ? (
            <View style={styles.chipsWrap}>
              {selectedAltHosts.map(u => (
                <Pressable
                  key={u.id}
                  onPress={() => setSelectedAltHosts(prev => prev.filter(x => x.id !== u.id))}
                  style={[styles.chip, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary }]}>
                  <Text style={[theme.typography.caption, { color: theme.colors.primary }]}>
                    {u.name || u.email} ✕
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </ClayCard>

        {error ? (
          <View
            accessibilityRole="alert"
            style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger }]}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
          </View>
        ) : null}

        <ClayButton
          title={t('meetings.scheduleTitle')}
          size="lg"
          loading={scheduleMutation.isPending}
          onPress={handleSubmit}
        />
      </View>
    </ScreenContainer>
  );
}

function ToggleRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.toggleRow}>
      <Text style={[theme.typography.bodySmall, { color: theme.colors.textPrimary, flex: 1 }]}>
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 12,
    gap: 14,
  },
  card: {
    gap: 12,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  recurrenceExtra: {
    gap: 12,
    marginTop: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 2,
  },
  searchResults: {
    gap: 6,
  },
  resultItem: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
});
