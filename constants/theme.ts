import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';

// Notion-style design tokens
export const N = {
  bg: '#ffffff',
  panel: '#f7f6f3',
  hover: '#f1f0ed',
  ink: '#37352f',
  inkMuted: '#787774',
  inkFaint: '#9b9a97',
  rule: '#ebeae6',
  ruleStrong: '#d3d1cb',
  accent: '#2383e2',
  accentSoft: '#e7f0fa',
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
};

export const lightTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: N.accent,
    primaryContainer: N.accentSoft,
    secondary: N.inkMuted,
    secondaryContainer: N.panel,
    surface: N.bg,
    surfaceVariant: N.panel,
    onSurface: N.ink,
    onSurfaceVariant: N.inkMuted,
    outline: N.rule,
    background: N.bg,
    error: N.danger,
    errorContainer: '#fde8e8',
  },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#5a9fd4',
    primaryContainer: '#1a3a5c',
    secondary: '#9b9a97',
    secondaryContainer: '#2d2d2d',
    surface: '#1f1f1f',
    surfaceVariant: '#2d2d2d',
    onSurface: '#e9e9e7',
    onSurfaceVariant: '#9b9a97',
    outline: '#3a3a38',
    background: '#191919',
    error: '#eb5757',
    errorContainer: '#3d1515',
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
