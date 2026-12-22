import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';
import es from './locales/es.json';
import ar from './locales/ar.json';
import { preferencesStorage } from '@/storage/preferencesStorage';

const savedLang = preferencesStorage.getString(preferencesStorage.keys.LANGUAGE) || 'en';

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    compatibilityJSON: 'v3',
    lng: savedLang,
    fallbackLng: 'en',
    resources: {
      en: { translation: en },
      hi: { translation: hi },
      es: { translation: es },
      ar: { translation: ar },
    },
    interpolation: {
      escapeValue: false,
    },
  });
}

export const SUPPORTED_APP_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', rtl: false },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', rtl: false },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', rtl: false },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true },
] as const;

export default i18n;
