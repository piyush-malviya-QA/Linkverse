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
