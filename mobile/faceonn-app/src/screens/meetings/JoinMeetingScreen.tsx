import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { HeaderBar } from '@/components/ui/HeaderBar';
import { ClayCard } from '@/components/ui/ClayCard';
import { JoinMeetingForm } from '@/components/auth/AuthSheetForms';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Props = StackScreenProps<RootStackParamList, 'JoinMeeting'>;

export function JoinMeetingScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();

  return (
    <ScreenContainer
      scroll
      keyboardAware
      header={<HeaderBar title={t('meetings.joinTitle')} onBack={() => navigation.goBack()} />}>
      <View style={styles.header}>
        <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }]}>
          {t('meetings.joinTitle')}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.sub]}>
          {t('meetings.joinSubtitle')}
        </Text>
      </View>

      <ClayCard elevated style={styles.card}>
        <JoinMeetingForm
          initialRoomId={route.params?.roomId}
          initialPasscode={route.params?.passcode}
          onContinueToWaitingRoom={params => navigation.navigate('WaitingRoom', params)}
        />
      </ClayCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: 16,
    marginBottom: 16,
  },
  sub: {
    marginTop: 6,
  },
  card: {
    padding: 18,
  },
});
