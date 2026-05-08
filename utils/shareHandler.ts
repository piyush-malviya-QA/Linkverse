import { NativeModules, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';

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

let pendingSharedUrl: string | null = null;

export const getPendingSharedUrl = (): string | null => {
  const url = pendingSharedUrl;
  pendingSharedUrl = null;
  return url;
};

const navigateToQuickSave = (url: string): void => {
  try {
    router.push({ pathname: '/quicksave', params: { sharedUrl: url } });
  } catch {
    // Navigation not yet available — store for later
    pendingSharedUrl = url;
  }
};

// Eagerly check for initial share at module load time — navigates to
// quicksave screen so user can add tags/collection before saving.
try {
  if (ShareMenu) {
    const shareMenuInstance = ShareMenu.default || ShareMenu;
    if (shareMenuInstance && typeof shareMenuInstance.getInitialShare === 'function') {
      shareMenuInstance.getInitialShare((share: any) => {
        if (!share?.data) return;
        const url = extractUrl(share.data);
        if (url) {
          // Store for navigation after React mounts
          pendingSharedUrl = url;
        }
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

    // Warm-start listener — navigate directly to quicksave since React is mounted
    shareMenuInstance.addNewShareListener((share: any) => {
      if (!share?.data) return;
      const url = extractUrl(share.data);
      if (url) navigateToQuickSave(url);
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
