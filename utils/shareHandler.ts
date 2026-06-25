import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

let shareIntentsInitialized = false;

const extractUrl = (data: unknown): string | null => {
  let text = '';
  if (typeof data === 'string') {
    text = data;
  } else if (Array.isArray(data)) {
    for (const item of data) {
      const candidate = typeof item === 'string' ? item : (item as any)?.data ?? '';
      if (typeof candidate === 'string') text += ' ' + candidate;
    }
  }
  const match = text.match(/https:\/\/[^\s]*/);
  if (!match) return null;
  return match[0].replace(/[.,)>\]'"!?]+$/, '');
};

const navigateToQuickSave = (url: string): void => {
  const attempt = (retries: number) => {
    try {
      router.push({ pathname: '/quicksave', params: { sharedUrl: url } });
    } catch {
      if (retries > 0) {
        setTimeout(() => attempt(retries - 1), 200);
      }
    }
  };
  attempt(5);
};

export const setupShareIntents = () => {
  if (shareIntentsInitialized) return;
  shareIntentsInitialized = true;

  if (Platform.OS === 'ios') {
    let ReceiveSharingIntent: any = null;
    try {
      ReceiveSharingIntent = require('react-native-receive-sharing-intent').default;
    } catch {
      ReceiveSharingIntent = null;
    }
    if (!ReceiveSharingIntent) return;
    try {
      ReceiveSharingIntent.getReceivedFiles(
        (files: any[]) => {
          if (!files?.length) return;
          const file = files[0];
          const raw = file?.weblink || file?.text || file?.subject || '';
          const url = extractUrl(raw);
          if (url) navigateToQuickSave(url);
        },
        () => {},
        'text',
      );
    } catch {
      // unavailable in Expo Go / web
    }
    return;
  }

  // Android: share intents are handled natively by ShareDialogActivity.
  // No JS-side intent processing needed.
};

export const setupDeepLinking = () => {
  const handleDeepLink = (url: string) => {
    const parsedUrl = Linking.parse(url);
    if (parsedUrl.scheme === 'linkverse' || parsedUrl.scheme === 'com.save.linkverse') {
      if (parsedUrl.path === '/add' && parsedUrl.queryParams?.url) {
        const sharedUrl = parsedUrl.queryParams.url as string;
        setTimeout(() => {
          try {
            AsyncStorage.getItem('onboarding_complete').then((onboarded) => {
              if (onboarded === 'true') {
                router.replace('/(tabs)');
                setTimeout(() => {
                  router.push({ pathname: '/addlink', params: { sharedUrl } });
                }, 100);
              } else {
                router.replace('/onboarding');
              }
            }).catch(() => {
              router.replace('/(tabs)');
              setTimeout(() => {
                router.push({ pathname: '/addlink', params: { sharedUrl } });
              }, 100);
            });
          } catch {
            // navigation not yet ready
          }
        }, 200);
      }
    }
  };

  Linking.addEventListener('url', ({ url }) => handleDeepLink(url));

  Linking.getInitialURL()
    .then(url => { if (url) handleDeepLink(url); })
    .catch(() => {});
};
