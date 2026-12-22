export const palette = {
  // Brand Royal / Electric Blue (Faceonn identity)
  brand50: '#EEF4FD',
  brand100: '#DCE8FB',
  brand200: '#BDD4F8',
  brand300: '#8EB7F4',
  brand400: '#4F8EF0',
  brand500: '#1D5CE5',
  brand600: '#1649C4',
  brand700: '#113A9E',
  brand800: '#0D2C7A',
  brand900: '#0B1B48',

  accentCyan: '#06B6D4',
  accentMint: '#10B981',
  accentRose: '#F43F5E',
  accentAmber: '#F59E0B',

  // Light surfaces (clean crisp white & soft ice-blue tones)
  lightBg: '#FFFFFF',
  lightSurface: '#FFFFFF',
  lightSurfaceElevated: '#F7FAFF',
  lightSurfacePressed: '#EDF2FA',
  lightSearchBg: '#F1F5FA',
  lightActionSoft: '#EEF4FD',
  lightActionBorder: '#DCE7F9',
  lightBorder: '#E4EAF3',
  lightBorderSubtle: '#EEF2F7',
  lightTextPrimary: '#0F172A',
  lightTextSecondary: '#475569',
  lightTextMuted: '#64748B',

  // Dark surfaces (deep slate obsidian tones)
  darkBg: '#0B111E',
  darkSurface: '#131B2E',
  darkSurfaceElevated: '#172238',
  darkSurfacePressed: '#1E2B45',
  darkSearchBg: '#141D30',
  darkActionSoft: '#132038',
  darkActionBorder: '#223354',
  darkBorder: '#222F4A',
  darkBorderSubtle: '#192338',
  darkTextPrimary: '#F8FAFC',
  darkTextSecondary: '#CBD5E1',
  darkTextMuted: '#94A3B8',

  // AMOLED surfaces (true #000000 pitch-black OLED tones)
  amoledBg: '#000000',
  amoledSurface: '#05070B',
  amoledSurfaceElevated: '#0A0E16',
  amoledSurfacePressed: '#111826',
  amoledSearchBg: '#0A0D14',
  amoledActionSoft: '#090F1A',
  amoledActionBorder: '#1A253A',
  amoledBorder: '#1B2434',
  amoledBorderSubtle: '#141B28',
  amoledTextPrimary: '#FFFFFF',
  amoledTextSecondary: '#C2CEDE',
  amoledTextMuted: '#7E8BA3',

  // Status
  success: '#10B981',
  successSoftLight: '#E6F9F2',
  successSoftDark: '#0D2E25',
  warning: '#F59E0B',
  warningSoftLight: '#FEF6E6',
  warningSoftDark: '#2E230B',
  danger: '#EF4444',
  dangerSoftLight: '#FEECEE',
  dangerSoftDark: '#311419',
  info: '#3B82F6',
  infoSoftLight: '#EAF2FF',
  infoSoftDark: '#12223E',

  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '700' as const, letterSpacing: -0.6 },
  h1: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const, letterSpacing: -0.4 },
  h2: { fontSize: 20, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 17, lineHeight: 24, fontWeight: '600' as const, letterSpacing: -0.1 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontWeight: '500' as const },
  bodySmall: { fontSize: 13, lineHeight: 19, fontWeight: '400' as const },
  bodySmallMedium: { fontSize: 13, lineHeight: 19, fontWeight: '500' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '600' as const, letterSpacing: 0.4 },
} as const;

export const sizes = {
  iconSm: 16,
  iconMd: 20,
  iconLg: 24,
  iconXl: 32,
  buttonSm: 40,
  buttonMd: 48,
  buttonLg: 54,
  inputHeight: 50,
  minTouchTarget: 44,
  maxContentWidth: 640,
} as const;

export const durations = {
  fast: 140,
  normal: 220,
  slow: 360,
} as const;

export const zIndex = {
  base: 0,
  card: 10,
  sticky: 20,
  overlay: 40,
  modal: 60,
  toast: 80,
} as const;
