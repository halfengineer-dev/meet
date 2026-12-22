import { useCallback } from 'react';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import faceonnI18n from './index';

export function useAppTranslation() {
  const language = usePreferencesStore(state => state.language);

  const t = useCallback(
    (key: string, options?: Record<string, unknown>): string => {
      if (faceonnI18n.language !== language) {
        faceonnI18n.changeLanguage(language).catch(() => {});
      }
      return String(
        faceonnI18n.t(key, { lng: language, ns: 'translation', ...options } as never),
      );
    },
    [language],
  );

  return { t, i18n: faceonnI18n };
}
