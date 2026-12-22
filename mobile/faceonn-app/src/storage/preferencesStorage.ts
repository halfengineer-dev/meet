import { MMKV } from 'react-native-mmkv';

export const mmkv = new MMKV({
  id: 'faceonn-app-preferences',
});

const PREF_KEYS = {
  THEME: 'pref.theme',
  LANGUAGE: 'pref.language',
  ONBOARDING_DONE: 'pref.onboarding_done',
  REMEMBER_EMAIL: 'pref.remember_email',
  SAVED_EMAIL: 'pref.saved_email',
  GUEST_DISPLAY_NAME: 'pref.guest_display_name',
  AUDIO_MUTED_DEFAULT: 'pref.audio_muted_default',
  VIDEO_MUTED_DEFAULT: 'pref.video_muted_default',
  PREFERRED_AUDIO_OUTPUT: 'pref.audio_output',
  VIDEO_QUALITY: 'pref.video_quality',
  MIRROR_VIDEO: 'pref.mirror_video',
  AUTO_PIP_ENABLED: 'pref.auto_pip_enabled',
  BLUR_BACKGROUND: 'pref.blur_background',
  ALWAYS_SHOW_PREVIEW: 'pref.always_show_preview',
  CAPTIONS_ENABLED_DEFAULT: 'pref.captions_default',
  CAPTION_LANGUAGE: 'pref.caption_language',
  SPOKEN_LANGUAGE: 'pref.spoken_language',
  NOTIF_REMINDERS: 'pref.notif_reminders',
  NOTIF_INVITATIONS: 'pref.notif_invitations',
  NOTIF_UPDATES: 'pref.notif_updates',
  NOTIF_ACCOUNT: 'pref.notif_account',
} as const;

export const preferencesStorage = {
  getString(key: string): string | undefined {
    return mmkv.getString(key);
  },
  setString(key: string, value: string): void {
    mmkv.set(key, value);
  },
  getBoolean(key: string, fallback = false): boolean {
    if (!mmkv.contains(key)) {
      return fallback;
    }
    return mmkv.getBoolean(key) ?? fallback;
  },
  setBoolean(key: string, value: boolean): void {
    mmkv.set(key, value);
  },
  delete(key: string): void {
    mmkv.delete(key);
  },
  keys: PREF_KEYS,
};
