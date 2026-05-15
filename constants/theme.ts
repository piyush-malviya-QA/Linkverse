import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';

// Notion-style design tokens
export const N = {
  bg: '#ffffff',
  panel: '#faf9f7',
  hover: '#f1f0ed',
  ink: '#2d2a26',
  inkMuted: '#767468',
  inkFaint: '#9c9a94',
  rule: '#e8e7e3',
  ruleStrong: '#d4d3cf',
  accent: '#2563eb',
  accentSoft: '#e7f0fa',
  surface: '#f5f4f1',
  pinYellow: '#fdecc8',
  pinYellowText: '#876930',
  tagBlue: '#d3e5ef',
  tagBlueText: '#183347',
  tagGreen: '#dbeddb',
  tagGreenText: '#1c3a1c',
  tagPurple: '#e8deee',
  tagPurpleText: '#492f64',
  tagOrange: '#faebdd',
  tagOrangeText: '#5c3b23',
  tagPink: '#f5e0e9',
  tagPinkText: '#5d1d3a',
  archive: '#787774',
  danger: '#eb5757',
  success: '#22c55e',
  warning: '#f59e0b',

  // Button colors
  btnPrimary: '#1976d2',
  btnPrimaryDisabled: '#b0c4de',
  btnSecondary: '#9c27b0',
  btnSecondaryDisabled: '#ce93d8',
  btnTertiary: '#40c4ff',
  btnTertiaryDisabled: '#b3e5fc',
  btnDisabledBg: '#e0e0e0',
  btnDisabledText: '#9e9e9e',
};

export const lightTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#2563eb',
    primaryContainer: '#dbeafe',
    secondary: '#767468',
    secondaryContainer: '#faf9f7',
    surface: '#ffffff',
    surfaceVariant: '#f5f4f1',
    onSurface: '#2d2a26',
    onSurfaceVariant: '#767468',
    outline: '#e8e7e3',
    background: '#ffffff',
    error: '#dc2626',
    errorContainer: '#fef2f2',
  },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#60a5fa',
    primaryContainer: '#1e3a5c',
    secondary: '#a1a19a',
    secondaryContainer: '#2a2a28',
    surface: '#1c1c1c',
    surfaceVariant: '#262624',
    onSurface: '#e8e8e6',
    onSurfaceVariant: '#a1a19a',
    outline: '#3a3a38',
    background: '#141414',
    error: '#f87171',
    errorContainer: '#450a0a',
  },
};

export const material3Colors = {
  light: lightTheme.colors,
  dark: darkTheme.colors,
};

export const bottomNavigationStyles = {
  light: {
    backgroundColor: lightTheme.colors.surface,
    activeColor: lightTheme.colors.primary,
    inactiveColor: lightTheme.colors.onSurfaceVariant,
    activeIndicatorColor: lightTheme.colors.primaryContainer,
    shadowColor: N.rule,
  },
  dark: {
    backgroundColor: darkTheme.colors.surface,
    activeColor: darkTheme.colors.primary,
    inactiveColor: darkTheme.colors.onSurfaceVariant,
    activeIndicatorColor: '#2d2d2d',
    shadowColor: 'rgba(0,0,0,0.3)',
  },
};

export const materialBottomBarStyles = {
  elevation: 2,
  shadowOffset: { width: 0, height: -1 },
  shadowOpacity: 0.08,
  shadowRadius: 4,
  height: 72,
  paddingBottom: 12,
  paddingTop: 8,
  borderTopLeftRadius: 0,
  borderTopRightRadius: 0,
  borderTopWidth: 1,
};
