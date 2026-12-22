import React from 'react';
import { Pressable, StyleSheet, Switch, Text, useColorScheme, View } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { SUPPORTED_APP_LANGUAGES } from '@/i18n';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { amoledTheme, AppTheme, darkTheme, lightTheme, ThemePreference } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { ZoomedSubScreen } from '@/components/ui/ZoomedSubScreen';
import { Section, SettingsCard, SettingsRow } from '@/components/ui/SettingsPrimitives';
import { pageMorph } from '@/components/morph';

type Props = StackScreenProps<RootStackParamList, 'AppSettings'>;

function ThemeMiniPreview({ p }: { p: AppTheme }) {
  return (
    <View style={[styles.preview, { backgroundColor: p.colors.background }]}>
      <View style={[styles.previewHero, { backgroundColor: p.colors.primary }]} />
      <View
        style={[
          styles.previewCard,
          {
            backgroundColor: p.colors.surface,
            borderColor: p.colors.border,
          },
        ]}>
        <View style={[styles.previewLine, { backgroundColor: p.colors.textPrimary }]} />
        <View
          style={[
            styles.previewLine,
            styles.previewLineShort,
            { backgroundColor: p.colors.primary },
          ]}
        />
      </View>
      <View style={[styles.previewDot, { backgroundColor: p.colors.primary }]} />
    </View>
  );
}

export function AppSettingsScreen({ navigation }: Props) {
  const theme = useTheme();
  const systemScheme = useColorScheme();
  const { t, i18n } = useAppTranslation();
  const themePreference = usePreferencesStore(state => state.themePreference);
  const setThemePreference = usePreferencesStore(state => state.setThemePreference);
  const language = usePreferencesStore(state => state.language);
  const setLanguage = usePreferencesStore(state => state.setLanguage);
  const captionsDefault = usePreferencesStore(state => state.captionsEnabledDefault);
  const setCaptionsDefault = usePreferencesStore(state => state.setCaptionsEnabledDefault);

  const themes: Array<{ key: ThemePreference; label: string }> = [
    { key: 'system', label: t('profile.themeSystem') },
    { key: 'light', label: t('profile.themeLight') },
    { key: 'dark', label: t('profile.themeDark') },
    { key: 'amoled', label: t('profile.themeAmoled') },
  ];

  const previewThemeFor = (key: Exclude<ThemePreference, 'system'>) =>
    key === 'amoled' ? amoledTheme : key === 'dark' ? darkTheme : lightTheme;

  return (
    <ZoomedSubScreen
      title={t('profile.appSettings')}
      titleMorph={pageMorph('appSettings')}
      onBack={() => navigation.goBack()}>
      <Section title={t('profile.theme').toUpperCase()}>
        <View style={styles.themeWrap}>
          <View style={styles.tiles}>
            {themes.map(item => {
              const active = item.key === themePreference;
              const systemDark = systemScheme === 'dark' ? darkTheme : lightTheme;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${item.label} appearance`}
                  onPress={() => setThemePreference(item.key)}
                  style={styles.tile}>
                  <View
                    style={[
                      styles.frame,
                      { borderColor: active ? theme.colors.primary : theme.colors.border },
                      active && styles.frameActive,
                    ]}>
                    {item.key === 'system' ? (
                      <View style={styles.split}>
                        <View style={styles.half}>
                          <ThemeMiniPreview p={lightTheme} />
                        </View>
                        <View style={styles.half}>
                          <ThemeMiniPreview p={systemDark === darkTheme ? darkTheme : darkTheme} />
                        </View>
                      </View>
                    ) : (
                      <ThemeMiniPreview p={previewThemeFor(item.key)} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.tileLabel,
                      { color: active ? theme.colors.primary : theme.colors.textPrimary },
                      active && styles.tileLabelActive,
                    ]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
            {t('profile.themeHint')}
          </Text>
        </View>
      </Section>

      <Section title={t('profile.language').toUpperCase()}>
        <View style={styles.langWrap}>
          <View style={styles.chips}>
            {SUPPORTED_APP_LANGUAGES.map(lang => {
              const active = lang.code === language;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => {
                    setLanguage(lang.code);
                    i18n.changeLanguage(lang.code);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      theme.typography.bodySmallMedium,
                      { color: active ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}>
                    {lang.nativeLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Section>

      <SettingsCard padded>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={[theme.typography.title, { color: theme.colors.textPrimary }]}>
              Live Captions by Default
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
              Automatically enable on-video subtitles when entering a meeting.
            </Text>
          </View>
          <Switch value={captionsDefault} onValueChange={setCaptionsDefault} />
        </View>
      </SettingsCard>

      <Section title="DEVICE & SECURITY">
        <SettingsRow
          first
          title={t('profile.audioSettings')}
          titleMorph={pageMorph('audioSettings')}
          onPress={() => navigation.navigate('AudioSettings')}
        />
        <SettingsRow
          title={t('profile.videoSettings')}
          titleMorph={pageMorph('videoSettings')}
          onPress={() => navigation.navigate('VideoSettings')}
        />
        <SettingsRow
          title={t('profile.notificationSettings')}
          titleMorph={pageMorph('notificationSettings')}
          onPress={() => navigation.navigate('NotificationSettings')}
        />
        <SettingsRow
          title={t('profile.privacySecurity')}
          titleMorph={pageMorph('privacySecurity')}
          onPress={() => navigation.navigate('PrivacySecurity')}
        />
      </Section>
    </ZoomedSubScreen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  themeWrap: {
    padding: 14,
    gap: 12,
  },
  tiles: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  frame: {
    width: '100%',
    aspectRatio: 0.62,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  frameActive: {
    borderWidth: 2.5,
  },
  split: {
    flex: 1,
    flexDirection: 'row',
  },
  half: {
    flex: 1,
    overflow: 'hidden',
  },
  preview: {
    flex: 1,
    padding: 5,
    gap: 4,
  },
  previewHero: {
    height: '24%',
    borderRadius: 4,
  },
  previewCard: {
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 3,
  },
  previewLine: {
    height: 3,
    borderRadius: 2,
    width: '75%',
    opacity: 0.85,
  },
  previewLineShort: {
    width: '45%',
  },
  previewDot: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  tileLabel: {
    fontSize: 13,
  },
  tileLabelActive: {
    fontWeight: '600',
  },
  hint: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  langWrap: {
    padding: 14,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
