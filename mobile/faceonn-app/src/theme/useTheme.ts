import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { amoledTheme, AppTheme, darkTheme, lightTheme } from './themes';

export function useTheme(): AppTheme {
  const systemScheme = useColorScheme();
  const themePreference = usePreferencesStore(state => state.themePreference);

  if (themePreference === 'amoled') {
    return amoledTheme;
  }

  const resolvedMode =
    themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themePreference;

  return resolvedMode === 'dark' ? darkTheme : lightTheme;
}
