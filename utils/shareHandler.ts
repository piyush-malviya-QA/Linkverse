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
  if (!ReceiveSharingIntent) return;
  try {
    // getReceivedFiles handles both cold-start (fires immediately) and warm-start
    // (via its internal AppState listener). The native layer calls setIntent(null)
    // after each read, so duplicate processing is not possible.
    // Do NOT call clearReceivedFiles() — that sets isClear=true on the singleton
    // and permanently disables warm-start processing.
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
