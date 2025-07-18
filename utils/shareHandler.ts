import * as Linking from 'expo-linking';
import { router } from 'expo-router';

// ShareMenu might not be available in development environment
let ShareMenu: any;
try {
  // @ts-ignore
  ShareMenu = require('react-native-share-menu'); // eslint-disable-line
} catch {
  ShareMenu = null;
}

export interface SharedContent {
  url?: string;
  text?: string;
  title?: string;
}

export const handleSharedContent = (content: SharedContent) => {
  if (content.url && content.url.startsWith('http')) {
    // Navigate to add link page with the shared URL
    router.push({
      pathname: '/addlink',
      params: { sharedUrl: content.url }
    });
  } else if (content.text) {
    // Check if text contains a URL
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const matches = content.text.match(urlRegex);
    if (matches && matches.length > 0) {
      router.push({
        pathname: '/addlink',
        params: { sharedUrl: matches[0] }
      });
    }
  }
};

export const setupShareIntents = () => {
  try {
    // Check if ShareMenu is available and properly initialized
    if (!ShareMenu) {
      console.warn('ShareMenu module is not available');
      return;
    }

    // Handle default export vs named export
    const shareMenuInstance = ShareMenu.default || ShareMenu;
    
    if (!shareMenuInstance || typeof shareMenuInstance.getInitialShare !== 'function') {
      console.warn('ShareMenu is not properly initialized or methods are not available');
      return;
    }

    // Handle share menu intents
    shareMenuInstance.getInitialShare((share: any) => {
      if (share?.data) {
        handleSharedContent({ text: share.data });
      }
    });

    // Listen for share intents
    shareMenuInstance.addNewShareListener((share: any) => {
      if (share?.data) {
        handleSharedContent({ text: share.data });
      }
    });

    console.log('Share intents setup completed');
  } catch (error) {
    console.warn('Failed to setup share intents:', error);
  }
};

export const setupDeepLinking = () => {
  const handleDeepLink = (url: string) => {
    const parsedUrl = Linking.parse(url);
    
    if (parsedUrl.scheme === 'linkverse') {
      // Handle custom scheme URLs
      if (parsedUrl.path === '/add' && parsedUrl.queryParams?.url) {
        router.push({
          pathname: '/addlink',
          params: { sharedUrl: parsedUrl.queryParams.url as string }
        });
      }
    }
  };

  // Listen for deep links
  Linking.addEventListener('url', ({ url }) => handleDeepLink(url));
  
  // Handle app launch with deep link
  Linking.getInitialURL().then((url) => {
    if (url) {
      handleDeepLink(url);
    }
  });

  // Setup share intents
  setupShareIntents();
};
