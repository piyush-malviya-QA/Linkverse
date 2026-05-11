import { AppState, AppStateStatus } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';

let ReceiveSharingIntent: any = null;
try {
  ReceiveSharingIntent = require('react-native-receive-sharing-intent').default;
} catch {
  ReceiveSharingIntent = null;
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
    pendingSharedUrl = url;
  }
};

const checkReceivedShares = (navigate: boolean): void => {
  if (!ReceiveSharingIntent) return;
  try {
    ReceiveSharingIntent.getReceivedFiles(
      (files: any[]) => {
        if (!files?.length) return;
        const file = files[0];
        const raw = file?.weblink || file?.text || file?.subject || '';
        const url = extractUrl(raw);
        if (url) {
          if (navigate) {
            navigateToQuickSave(url);
          } else {
            pendingSharedUrl = url;
          }
        }
        ReceiveSharingIntent.clearReceivedFiles();
      },
      () => {},
      'text',
    );
  } catch {
    // unavailable in Expo Go / web
  }
};

// Cold-start: check before React mounts, store for later navigation
checkReceivedShares(false);

export const setupShareIntents = () => {
  // Warm-start: when app returns to foreground re-check for a new intent
  AppState.addEventListener('change', (nextState: AppStateStatus) => {
    if (nextState === 'active') {
      checkReceivedShares(true);
    }
  });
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

  setupShareIntents();
};
