import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';

export const lightTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#6366F1',
    primaryContainer: '#E0E7FF',
    secondary: '#7C3AED',
    secondaryContainer: '#F3E8FF',
    tertiary: '#059669',
    tertiaryContainer: '#ECFDF5',
    surface: '#FFFFFF',
    surfaceVariant: '#F8FAFC',
    onSurface: '#1F2937',
    onSurfaceVariant: '#6B7280',
    outline: '#E5E7EB',
    background: '#F9FAFB',
    error: '#EF4444',
    errorContainer: '#FEE2E2',
  },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#818CF8',
    primaryContainer: '#4338CA',
    secondary: '#A78BFA',
    secondaryContainer: '#6D28D9',
    tertiary: '#34D399',
    tertiaryContainer: '#047857',
    surface: '#1F2937',
    surfaceVariant: '#374151',
    onSurface: '#F9FAFB',
    onSurfaceVariant: '#D1D5DB',
    outline: '#4B5563',
    background: '#111827',
    error: '#F87171',
    errorContainer: '#7F1D1D',
  },
};

export const material3Colors = {
  light: lightTheme.colors,
  dark: darkTheme.colors,
};

// Additional Material Design 3 bottom navigation styles
export const bottomNavigationStyles = {
  light: {
    backgroundColor: lightTheme.colors.surface,
    activeColor: lightTheme.colors.primary,
    inactiveColor: lightTheme.colors.onSurfaceVariant,
    activeIndicatorColor: lightTheme.colors.primaryContainer,
    shadowColor: lightTheme.colors.shadow,
  },
  dark: {
    backgroundColor: darkTheme.colors.surface,
    activeColor: darkTheme.colors.primary,
    inactiveColor: darkTheme.colors.onSurfaceVariant,
    activeIndicatorColor: darkTheme.colors.primaryContainer,
    shadowColor: darkTheme.colors.shadow,
  },
};

export const materialBottomBarStyles = {
  elevation: 8,
  shadowOffset: { width: 0, height: -4 },
  shadowOpacity: 0.12,
  shadowRadius: 8,
  height: 80,
  paddingBottom: 16,
  paddingTop: 12,
  borderTopLeftRadius: 16,
  borderTopRightRadius: 16,
  borderTopWidth: 0,
};
