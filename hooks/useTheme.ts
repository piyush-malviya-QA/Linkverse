import { useEffect } from 'react';
import { useColorScheme, Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DARK, LIGHT } from '../constants/theme';
import type { Theme } from '../constants/theme';

const STORAGE_KEY = 'lv-theme';
export type ThemeMode = 'light' | 'dark' | 'system';

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'light' ? LIGHT : DARK;
}

export function useThemeSetup() {
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark') {
        Appearance.setColorScheme(saved);
      }
    }).catch(() => {});
  }, []);
}

export async function setAppTheme(mode: ThemeMode): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, mode);
  if (mode === 'system') {
    const sys = Appearance.getColorScheme() ?? 'light';
    Appearance.setColorScheme(sys);
  } else {
    Appearance.setColorScheme(mode);
  }
}
