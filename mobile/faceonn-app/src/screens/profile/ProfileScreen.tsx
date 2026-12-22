import React, { useRef } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  HelpCircle,
  Info,
  LogOut,
  Mic,
  Settings,
  Shield,
  Video,
} from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { ClayButton } from '@/components/ui/ClayButton';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Section, SettingsCard, SettingsRow } from '@/components/ui/SettingsPrimitives';
import {
  ME_AVATAR,
  Morph,
  pageMorph,
  PageTitle,
  ZoomScreenWrapper,
} from '@/components/morph';
import {
  FLOATING_TAB_CLEARANCE,
  useOptionalTabBarScroll,
} from '@/components/navigation/TabBarScrollContext';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

type Nav = StackNavigationProp<RootStackParamList>;

export function ProfileScreen() {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const navigation = useNavigation<Nav>();
  const route = useRoute();
  const isZoomedModal = route.name === 'Profile';
  const scrollOffsetRef = useRef(0);
  const tabScroll = useOptionalTabBarScroll();

  const user = useAuthStore(state => state.user);
  const logout = useAuthStore(state => state.logout);
  const themePreference = usePreferencesStore(state => state.themePreference);

  const themeBadgeLabel =
    themePreference === 'amoled'
      ? t('profile.themeAmoled')
      : themePreference === 'dark'
        ? t('profile.themeDark')
        : themePreference === 'light'
          ? t('profile.themeLight')
          : t('profile.themeSystem');

  const handleLogout = () => {
    Alert.alert(t('auth.logout'), t('auth.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.logout'),
        style: 'destructive',
        onPress: async () => {
          await logout();
          navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
        },
      },
    ]);
  };

  const renderContent = (closeWithMorph?: () => void) => (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.background}
      />

      {isZoomedModal ? (
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={closeWithMorph ?? (() => navigation.goBack())}
            style={({ pressed }) => [
              styles.backBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
              pressed && styles.backPressed,
            ]}>
            <ArrowLeft size={20} color={theme.colors.textPrimary} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={e => {
          const y = e.nativeEvent.contentOffset.y;
          scrollOffsetRef.current = y;
          if (!isZoomedModal) {
            tabScroll?.reportScrollY(y);
          }
        }}
        contentContainerStyle={[
          styles.scrollContent,
          {
            maxWidth: theme.sizes.maxContentWidth,
            paddingBottom: isZoomedModal ? 48 : FLOATING_TAB_CLEARANCE,
          },
        ]}>
        <PageTitle
          title={t('tabs.profile')}
          morph={isZoomedModal ? pageMorph('profile') : undefined}
        />

        <SettingsCard padded>
          <View style={styles.profileRow}>
            {isZoomedModal ? (
              <Morph id={ME_AVATAR} role="target">
                <Avatar
                  name={user?.name}
                  email={user?.email}
                  avatarUrl={user?.avatarUrl}
                  size={60}
                />
              </Morph>
            ) : (
              <Avatar
                name={user?.name}
                email={user?.email}
                avatarUrl={user?.avatarUrl}
                size={60}
              />
            )}
            <View style={styles.profileInfo}>
              <Text style={[styles.profileName, { color: theme.colors.textPrimary }]}>
                {user?.name || 'Faceonn User'}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.textMuted }]}>
                {user?.email}
              </Text>
              <View style={styles.badges}>
                <Badge label={(user?.role || 'user').toUpperCase()} tone="primary" />
                {user?.organizationName ? (
                  <Badge label={user.organizationName} tone="info" />
                ) : null}
              </View>
            </View>
          </View>
          <View style={styles.editRow}>
            <ClayButton
              title={t('profile.editProfile')}
              variant="secondary"
              size="sm"
              style={styles.flexBtn}
              onPress={() => navigation.navigate('EditProfile')}
            />
            <ClayButton
              title="Verification"
              variant="outline"
              size="sm"
              style={styles.flexBtn}
              onPress={() => navigation.navigate('AccountVerification')}
            />
          </View>
        </SettingsCard>

        <Section title="PREFERENCES">
          <SettingsRow
            first
            icon={<Settings size={20} color={theme.colors.primary} />}
            title={t('profile.appSettings')}
            subtitle={`Appearance: ${themeBadgeLabel}`}
            titleMorph={pageMorph('appSettings')}
            right={<Badge label={themeBadgeLabel} tone="neutral" />}
            onPress={() => navigation.navigate('AppSettings')}
          />
          <SettingsRow
            icon={<Mic size={20} color={theme.colors.success} />}
            title={t('profile.audioSettings')}
            subtitle="Microphone default & Bluetooth routing"
            titleMorph={pageMorph('audioSettings')}
            onPress={() => navigation.navigate('AudioSettings')}
          />
          <SettingsRow
            icon={<Video size={20} color={theme.colors.info} />}
            title={t('profile.videoSettings')}
            subtitle="Camera default, mirror & quality"
            titleMorph={pageMorph('videoSettings')}
            onPress={() => navigation.navigate('VideoSettings')}
          />
          <SettingsRow
            icon={<Bell size={20} color={theme.colors.warning} />}
            title={t('profile.notificationSettings')}
            subtitle="Meeting reminders & invitations"
            titleMorph={pageMorph('notificationSettings')}
            onPress={() => navigation.navigate('NotificationSettings')}
          />
        </Section>

        <Section title="SECURITY & SUPPORT">
          <SettingsRow
            first
            icon={<Shield size={20} color={theme.colors.primary} />}
            title={t('profile.privacySecurity')}
            subtitle="Password & active device sessions"
            titleMorph={pageMorph('privacySecurity')}
            onPress={() => navigation.navigate('PrivacySecurity')}
          />
          <SettingsRow
            icon={<HelpCircle size={20} color={theme.colors.info} />}
            title={t('profile.helpSupport')}
            subtitle="FAQs, tickets & redacted diagnostics"
            titleMorph={pageMorph('helpSupport')}
            onPress={() => navigation.navigate('HelpSupport')}
          />
          <SettingsRow
            icon={<Info size={20} color={theme.colors.textSecondary} />}
            title={t('profile.about')}
            subtitle="Version, terms & privacy policy"
            titleMorph={pageMorph('aboutFaceonn')}
            onPress={() => navigation.navigate('AboutFaceonn')}
          />
        </Section>

        <View style={styles.logoutWrap}>
          <ClayButton
            title={t('auth.logout')}
            variant="danger"
            icon={<LogOut size={18} color="#FFFFFF" />}
            onPress={handleLogout}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  if (isZoomedModal) {
    return (
      <ZoomScreenWrapper
        morphIds={[ME_AVATAR, pageMorph('profile')]}
        onClose={() => navigation.goBack()}
        scrollOffsetRef={scrollOffsetRef}>
        {({ closeWithMorph }) => renderContent(closeWithMorph)}
      </ZoomScreenWrapper>
    );
  }

  return renderContent();
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: {
    opacity: 0.7,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 48,
    gap: 10,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  editRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  flexBtn: {
    flex: 1,
  },
  logoutWrap: {
    marginTop: 12,
    marginBottom: 16,
  },
});
