import { useTranslation } from 'react-i18next';

export function useAppTranslation() {
  const { t, i18n } = useTranslation();
  const ts = (key: string, options?: Record<string, unknown>): string =>
    String(t(key, options as never));
  return { t: ts, i18n };
}
