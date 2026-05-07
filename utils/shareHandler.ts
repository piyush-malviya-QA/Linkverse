import { BackHandler } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { autoSave } from './autoSave';

let ShareMenu: any;
try {
  ShareMenu = require('react-native-share-menu'); // eslint-disable-line
} catch {
  ShareMenu = null;
}

const processSharedUrl = (url: string): void => {
  // Fire-and-forget: pipeline runs in background JS thread
  // BackHandler.exitApp() returns user to previous app while pipeline continues
  autoSave(url).catch(() => {});
  BackHandler.exitApp();
};

export const setupShareIntents = () => {
  try {
    if (!ShareMenu) return;

    const shareMenuInstance = ShareMenu.default || ShareMenu;
    if (!shareMenuInstance || typeof shareMenuInstance.getInitialShare !== 'function') return;

    shareMenuInstance.getInitialShare((share: any) => {
      if (!share?.data) return;
      const text = typeof share.data === 'string' ? share.data : '';
      const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
      const url = urlMatch?.[0] ?? (text.startsWith('http') ? text : null);
      if (url) processSharedUrl(url);
    });

    shareMenuInstance.addNewShareListener((share: any) => {
      if (!share?.data) return;
      const text = typeof share.data === 'string' ? share.data : '';
      const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
      const url = urlMatch?.[0] ?? (text.startsWith('http') ? text : null);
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
