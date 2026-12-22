import { create } from 'zustand';
import { I18nManager } from 'react-native';
import { preferencesStorage } from '@/storage/preferencesStorage';
import { ThemePreference } from '@/theme/themes';

export type AudioOutputPreference = 'auto' | 'speaker' | 'earpiece' | 'bluetooth';
export type VideoQualityPreference = 'auto' | 'hd' | 'sd' | 'low';

interface PreferencesState {
  themePreference: ThemePreference;
  language: string;
  onboardingCompleted: boolean;
  rememberEmail: boolean;
  savedEmail: string;
  guestDisplayName: string;
  audioMutedDefault: boolean;
  videoMutedDefault: boolean;
  preferredAudioOutput: AudioOutputPreference;
  videoQuality: VideoQualityPreference;
  mirrorVideo: boolean;
  autoPipEnabled: boolean;
  blurBackground: boolean;
  alwaysShowPreview: boolean;
  captionsEnabledDefault: boolean;
  captionLanguage: string;
  spokenLanguage: string;
  notifReminders: boolean;
  notifInvitations: boolean;
  notifUpdates: boolean;
  notifAccount: boolean;

  setThemePreference: (theme: ThemePreference) => void;
  setLanguage: (lang: string) => void;
  setOnboardingCompleted: (done: boolean) => void;
  setRememberEmail: (remember: boolean, email?: string) => void;
  setGuestDisplayName: (name: string) => void;
  setAudioMutedDefault: (muted: boolean) => void;
  setVideoMutedDefault: (muted: boolean) => void;
  setPreferredAudioOutput: (output: AudioOutputPreference) => void;
  setVideoQuality: (quality: VideoQualityPreference) => void;
  setMirrorVideo: (mirror: boolean) => void;
  setAutoPipEnabled: (enabled: boolean) => void;
  setBlurBackground: (enabled: boolean) => void;
  setAlwaysShowPreview: (enabled: boolean) => void;
  setCaptionsEnabledDefault: (enabled: boolean) => void;
  setCaptionLanguage: (lang: string) => void;
  setSpokenLanguage: (lang: string) => void;
  setNotificationPref: (key: 'reminders' | 'invitations' | 'updates' | 'account', enabled: boolean) => void;
}

const k = preferencesStorage.keys;

export const usePreferencesStore = create<PreferencesState>(set => ({
  themePreference: (preferencesStorage.getString(k.THEME) as ThemePreference) || 'system',
  language: preferencesStorage.getString(k.LANGUAGE) || 'en',
  onboardingCompleted: preferencesStorage.getBoolean(k.ONBOARDING_DONE, false),
  rememberEmail: preferencesStorage.getBoolean(k.REMEMBER_EMAIL, true),
  savedEmail: preferencesStorage.getString(k.SAVED_EMAIL) || '',
  guestDisplayName: preferencesStorage.getString(k.GUEST_DISPLAY_NAME) || '',
  audioMutedDefault: preferencesStorage.getBoolean(k.AUDIO_MUTED_DEFAULT, false),
  videoMutedDefault: preferencesStorage.getBoolean(k.VIDEO_MUTED_DEFAULT, false),
  preferredAudioOutput:
    (preferencesStorage.getString(k.PREFERRED_AUDIO_OUTPUT) as AudioOutputPreference) || 'auto',
  videoQuality: (preferencesStorage.getString(k.VIDEO_QUALITY) as VideoQualityPreference) || 'hd',
  mirrorVideo: preferencesStorage.getBoolean(k.MIRROR_VIDEO, true),
  autoPipEnabled: preferencesStorage.getBoolean(k.AUTO_PIP_ENABLED, true),
  blurBackground: preferencesStorage.getBoolean(k.BLUR_BACKGROUND, false),
  alwaysShowPreview: preferencesStorage.getBoolean(k.ALWAYS_SHOW_PREVIEW, true),
  captionsEnabledDefault: preferencesStorage.getBoolean(k.CAPTIONS_ENABLED_DEFAULT, false),
  captionLanguage: preferencesStorage.getString(k.CAPTION_LANGUAGE) || 'original',
  spokenLanguage: preferencesStorage.getString(k.SPOKEN_LANGUAGE) || 'auto',
  notifReminders: preferencesStorage.getBoolean(k.NOTIF_REMINDERS, true),
  notifInvitations: preferencesStorage.getBoolean(k.NOTIF_INVITATIONS, true),
  notifUpdates: preferencesStorage.getBoolean(k.NOTIF_UPDATES, true),
  notifAccount: preferencesStorage.getBoolean(k.NOTIF_ACCOUNT, true),

  setThemePreference: themePreference => {
    preferencesStorage.setString(k.THEME, themePreference);
    set({ themePreference });
  },
  setLanguage: language => {
    preferencesStorage.setString(k.LANGUAGE, language);
    const shouldBeRTL = language === 'ar';
    if (I18nManager.isRTL !== shouldBeRTL) {
      I18nManager.allowRTL(shouldBeRTL);
      I18nManager.forceRTL(shouldBeRTL);
    }
    set({ language });
  },
  setOnboardingCompleted: onboardingCompleted => {
    preferencesStorage.setBoolean(k.ONBOARDING_DONE, onboardingCompleted);
    set({ onboardingCompleted });
  },
  setRememberEmail: (rememberEmail, email) => {
    preferencesStorage.setBoolean(k.REMEMBER_EMAIL, rememberEmail);
    if (!rememberEmail) {
      preferencesStorage.delete(k.SAVED_EMAIL);
      set({ rememberEmail, savedEmail: '' });
      return;
    }
    if (email !== undefined) {
      preferencesStorage.setString(k.SAVED_EMAIL, email);
      set({ rememberEmail, savedEmail: email });
      return;
    }
    set({ rememberEmail });
  },
  setGuestDisplayName: guestDisplayName => {
    preferencesStorage.setString(k.GUEST_DISPLAY_NAME, guestDisplayName);
    set({ guestDisplayName });
  },
  setAudioMutedDefault: audioMutedDefault => {
    preferencesStorage.setBoolean(k.AUDIO_MUTED_DEFAULT, audioMutedDefault);
    set({ audioMutedDefault });
  },
  setVideoMutedDefault: videoMutedDefault => {
    preferencesStorage.setBoolean(k.VIDEO_MUTED_DEFAULT, videoMutedDefault);
    set({ videoMutedDefault });
  },
  setPreferredAudioOutput: preferredAudioOutput => {
    preferencesStorage.setString(k.PREFERRED_AUDIO_OUTPUT, preferredAudioOutput);
    set({ preferredAudioOutput });
  },
  setVideoQuality: videoQuality => {
    preferencesStorage.setString(k.VIDEO_QUALITY, videoQuality);
    set({ videoQuality });
  },
  setMirrorVideo: mirrorVideo => {
    preferencesStorage.setBoolean(k.MIRROR_VIDEO, mirrorVideo);
    set({ mirrorVideo });
  },
  setAutoPipEnabled: autoPipEnabled => {
    preferencesStorage.setBoolean(k.AUTO_PIP_ENABLED, autoPipEnabled);
    set({ autoPipEnabled });
  },
  setBlurBackground: blurBackground => {
    preferencesStorage.setBoolean(k.BLUR_BACKGROUND, blurBackground);
    set({ blurBackground });
  },
  setAlwaysShowPreview: alwaysShowPreview => {
    preferencesStorage.setBoolean(k.ALWAYS_SHOW_PREVIEW, alwaysShowPreview);
    set({ alwaysShowPreview });
  },
  setCaptionsEnabledDefault: captionsEnabledDefault => {
    preferencesStorage.setBoolean(k.CAPTIONS_ENABLED_DEFAULT, captionsEnabledDefault);
    set({ captionsEnabledDefault });
  },
  setCaptionLanguage: captionLanguage => {
    preferencesStorage.setString(k.CAPTION_LANGUAGE, captionLanguage);
    set({ captionLanguage });
  },
  setSpokenLanguage: spokenLanguage => {
    preferencesStorage.setString(k.SPOKEN_LANGUAGE, spokenLanguage);
    set({ spokenLanguage });
  },
  setNotificationPref: (key, enabled) => {
    const map = {
      reminders: [k.NOTIF_REMINDERS, 'notifReminders'],
      invitations: [k.NOTIF_INVITATIONS, 'notifInvitations'],
      updates: [k.NOTIF_UPDATES, 'notifUpdates'],
      account: [k.NOTIF_ACCOUNT, 'notifAccount'],
    } as const;
    const [storageKey, stateKey] = map[key];
    preferencesStorage.setBoolean(storageKey, enabled);
    set({ [stateKey]: enabled } as Partial<PreferencesState>);
  },
}));
