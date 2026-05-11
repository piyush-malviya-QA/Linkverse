import { NativeModules, Platform } from 'react-native';

const { MinimizeApp } = NativeModules;

export const minimizeApp = async (): Promise<void> => {
  if (Platform.OS === 'android' && MinimizeApp) {
    MinimizeApp.minimize();
  }
};
