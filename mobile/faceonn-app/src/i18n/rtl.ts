import { I18nManager, Platform, TurboModuleRegistry } from 'react-native';

/**
 * Synchronizes React Native RTL layout flags cleanly with the active app language.
 * Prevents stale NSUserDefaults / system locale RTL state from mirroring LTR UIs.
 */
export function syncLayoutDirection(language: string): boolean {
  const shouldBeRTL = language === 'ar';

  if (Platform.OS === 'ios') {
    const settingsManager = TurboModuleRegistry?.get?.('SettingsManager') as
      | { setValues?: (values: Record<string, unknown>) => void }
      | null
      | undefined;
    settingsManager?.setValues?.({ FaceonnExplicitRTL: shouldBeRTL });
  }

  I18nManager.allowRTL?.(shouldBeRTL);
  I18nManager.forceRTL?.(shouldBeRTL);
  I18nManager.swapLeftAndRightInRTL?.(shouldBeRTL);
  return shouldBeRTL;
}
