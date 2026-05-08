import { NativeModules, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { autoSave } from './autoSave';

let ShareMenu: any;
try {
  ShareMenu = require('react-native-share-menu'); // eslint-disable-line
} catch {
  ShareMenu = null;
}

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
  const match = text.match(/https?:\/\/[^\s]*/);
  if (!match) return null;
  return match[0].replace(/[.,)>\]'"!?]+$/, '');
};

const processSharedUrl = (url: string): void => {
  if (Platform.OS === 'android') NativeModules.MoveToBack?.moveToBack();
  autoSave(url).catch(() => {});
};

// Eagerly check for initial share at module load time — fires before
// React renders, so the app goes to background with minimal flash.
try {
  if (ShareMenu) {
    const shareMenuInstance = ShareMenu.default || ShareMenu;
    if (shareMenuInstance && typeof shareMenuInstance.getInitialShare === 'function') {
      shareMenuInstance.getInitialShare((share: any) => {
        if (!share?.data) return;
        if (Platform.OS === 'android') NativeModules.MoveToBack?.moveToBack();
        const url = extractUrl(share.data);
        if (url) autoSave(url).catch(() => {});
      });
    }
  }
} catch {
  // Module must export regardless
}

export const setupShareIntents = () => {
  try {
    if (!ShareMenu) return;

    const shareMenuInstance = ShareMenu.default || ShareMenu;
    if (!shareMenuInstance || typeof shareMenuInstance.addNewShareListener !== 'function') return;

    // Warm-start listener only — cold start is handled at module level above
    shareMenuInstance.addNewShareListener((share: any) => {
      if (!share?.data) return;
      const url = extractUrl(share.data);
      if (url) processSharedUrl(url);
    });
  } catch {
    // Share intents unavailable in this environment
  }
};

export const setupDeepLinking = () => {
  const handleDeepLink = (url: string) => {
    const parsedUrl = Linking.parse(url);
    if (parsedUrl.scheme === 'linkverse' || parsedUrl.scheme === 'com.save.linkverse') {
      if (parsedUrl.path === '/add' && parsedUrl.queryParams?.url) {
        const sharedUrl = parsedUrl.queryParams.url as string;
        setTimeout(() => {
          try {
            router.replace('/(tabs)');
            setTimeout(() => {
              router.push({ pathname: '/(tabs)/addlink', params: { sharedUrl } });
            }, 100);
          } catch {
            // Navigation failed
          }
        }, 200);
      }
    }
  };

  Linking.addEventListener('url', ({ url }) => handleDeepLink(url));

  Linking.getInitialURL()
    .then(url => { if (url) handleDeepLink(url); })
    .catch(() => {});

  setupShareIntents();
};
