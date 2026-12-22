import { Platform, ViewStyle } from 'react-native';
import { palette, radius, sizes, spacing, typography } from './tokens';

export type ThemePreference = 'system' | 'light' | 'dark' | 'amoled';
export type ThemeVariant = 'light' | 'dark' | 'amoled';

export interface AppTheme {
  mode: 'light' | 'dark';
  variant: ThemeVariant;
  isAmoled: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceElevated: string;
    surfacePressed: string;
    searchBg: string;
    actionSoft: string;
    actionBorder: string;
    footerStripBg: string;
    cardGradientStart: string;
    cardGradientEnd: string;
    border: string;
    borderSubtle: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    primary: string;
    primaryHover: string;
    primarySoft: string;
    primaryText: string;
    accentCyan: string;
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    info: string;
    infoSoft: string;
    tabBarBg: string;
    overlay: string;
  };
  shadows: {
    clayCard: ViewStyle;
    claySoft: ViewStyle;
    clayButton: ViewStyle;
    floatingBar: ViewStyle;
  };
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  sizes: typeof sizes;
}

export const lightTheme: AppTheme = {
  mode: 'light',
  variant: 'light',
  isAmoled: false,
  colors: {
    background: palette.lightBg,
    surface: palette.lightSurface,
    surfaceElevated: palette.lightSurfaceElevated,
    surfacePressed: palette.lightSurfacePressed,
    searchBg: palette.lightSearchBg,
    actionSoft: palette.lightActionSoft,
    actionBorder: palette.lightActionBorder,
    footerStripBg: '#F6F8FC',
    cardGradientStart: '#FFFFFF',
    cardGradientEnd: '#EFF5FF',
    border: palette.lightBorder,
    borderSubtle: palette.lightBorderSubtle,
    textPrimary: palette.lightTextPrimary,
    textSecondary: palette.lightTextSecondary,
    textMuted: palette.lightTextMuted,
    primary: palette.brand500,
    primaryHover: palette.brand600,
    primarySoft: palette.brand50,
    primaryText: palette.white,
    accentCyan: palette.accentCyan,
    success: palette.success,
    successSoft: palette.successSoftLight,
    warning: palette.warning,
    warningSoft: palette.warningSoftLight,
    danger: palette.danger,
    dangerSoft: palette.dangerSoftLight,
    info: palette.info,
    infoSoft: palette.infoSoftLight,
    tabBarBg: '#FFFFFF',
    overlay: 'rgba(15, 23, 42, 0.45)',
  },
  shadows: {
    clayCard: Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.06,
        shadowRadius: 16,
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
    claySoft: Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
      },
      android: {
        elevation: 2,
      },
      default: {},
    }),
    clayButton: Platform.select({
      ios: {
        shadowColor: palette.brand600,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.24,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
      default: {},
    }),
    floatingBar: Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
      default: {},
    }),
  },
  spacing,
  radius,
  typography,
  sizes,
};

export const darkTheme: AppTheme = {
  mode: 'dark',
  variant: 'dark',
  isAmoled: false,
  colors: {
    background: palette.darkBg,
    surface: palette.darkSurface,
    surfaceElevated: palette.darkSurfaceElevated,
    surfacePressed: palette.darkSurfacePressed,
    searchBg: palette.darkSearchBg,
    actionSoft: palette.darkActionSoft,
    actionBorder: palette.darkActionBorder,
    footerStripBg: '#101727',
    cardGradientStart: '#18243B',
    cardGradientEnd: '#111A2C',
    border: palette.darkBorder,
    borderSubtle: palette.darkBorderSubtle,
    textPrimary: palette.darkTextPrimary,
    textSecondary: palette.darkTextSecondary,
    textMuted: palette.darkTextMuted,
    primary: palette.brand400,
    primaryHover: palette.brand500,
    primarySoft: 'rgba(79, 142, 240, 0.18)',
    primaryText: palette.white,
    accentCyan: palette.accentCyan,
    success: palette.success,
    successSoft: palette.successSoftDark,
    warning: palette.warning,
    warningSoft: palette.warningSoftDark,
    danger: palette.danger,
    dangerSoft: palette.dangerSoftDark,
    info: palette.info,
    infoSoft: palette.infoSoftDark,
    tabBarBg: '#0E1525',
    overlay: 'rgba(2, 6, 23, 0.7)',
  },
  shadows: {
    clayCard: Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.34,
        shadowRadius: 18,
      },
      android: {
        elevation: 4,
      },
      default: {},
    }),
    claySoft: Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.24,
        shadowRadius: 10,
      },
      android: {
        elevation: 2,
      },
      default: {},
    }),
    clayButton: Platform.select({
      ios: {
        shadowColor: palette.brand500,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
      default: {},
    }),
    floatingBar: Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.38,
        shadowRadius: 16,
      },
      android: {
        elevation: 10,
      },
      default: {},
    }),
  },
  spacing,
  radius,
  typography,
  sizes,
};

export const amoledTheme: AppTheme = {
  mode: 'dark',
  variant: 'amoled',
  isAmoled: true,
  colors: {
    background: palette.amoledBg,
    surface: palette.amoledSurface,
    surfaceElevated: palette.amoledSurfaceElevated,
    surfacePressed: palette.amoledSurfacePressed,
    searchBg: palette.amoledSearchBg,
    actionSoft: palette.amoledActionSoft,
    actionBorder: palette.amoledActionBorder,
    footerStripBg: '#030508',
    cardGradientStart: '#0B111C',
    cardGradientEnd: '#030407',
    border: palette.amoledBorder,
    borderSubtle: palette.amoledBorderSubtle,
    textPrimary: palette.amoledTextPrimary,
    textSecondary: palette.amoledTextSecondary,
    textMuted: palette.amoledTextMuted,
    primary: '#3B82F6',
    primaryHover: '#2563EB',
    primarySoft: 'rgba(59, 130, 246, 0.2)',
    primaryText: palette.white,
    accentCyan: palette.accentCyan,
    success: palette.success,
    successSoft: '#071E17',
    warning: palette.warning,
    warningSoft: '#1E1605',
    danger: palette.danger,
    dangerSoft: '#22090D',
    info: palette.info,
    infoSoft: '#0A172D',
    tabBarBg: '#000000',
    overlay: 'rgba(0, 0, 0, 0.82)',
  },
  shadows: {
    clayCard: { elevation: 0 },
    claySoft: { elevation: 0 },
    clayButton: Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
      },
      android: {
        elevation: 2,
      },
      default: {},
    }),
    floatingBar: { elevation: 0 },
  },
  spacing,
  radius,
  typography,
  sizes,
};
