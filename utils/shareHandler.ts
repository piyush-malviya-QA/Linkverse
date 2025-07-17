import * as Linking from 'expo-linking';
import { router } from 'expo-router';
// @ts-ignore
import ShareMenu from 'react-native-share-menu';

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
  // Handle share menu intents
  ShareMenu.getInitialShare((share: any) => {
    if (share?.data) {
      handleSharedContent({ text: share.data });
    }
  });

  // Listen for share intents
  ShareMenu.addNewShareListener((share: any) => {
    if (share?.data) {
      handleSharedContent({ text: share.data });
    }
  });

  console.log('Share intents setup completed');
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
