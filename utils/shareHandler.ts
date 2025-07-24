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
  image?: string;
  mimeType?: string;
  type?: 'text' | 'image' | 'url';
}

export const handleSharedContent = (content: SharedContent) => {
  const navigateToAddLink = (url: string, contentType: 'url' | 'image' = 'url') => {
    
    // Try multiple navigation strategies to ensure reliability
    const tryNavigation = (attempt: number = 1) => {
      const maxAttempts = 3;
      // Much faster navigation with minimal delays
      const baseDelay = 100; // Start with just 100ms delay
      const delay = baseDelay + (attempt * 200); // Smaller incremental delays
      
      setTimeout(() => {
        try {

          
          // Navigation params include content type for better handling
          const params = { 
            sharedUrl: url,
            contentType: contentType
          };
          
          // First try: Direct navigation (fastest approach)
          if (attempt === 1) {
            router.push({
              pathname: '/(tabs)/addlink',
              params
            });
          }
          // Second try: Navigate to tabs first to ensure layout is mounted
          else if (attempt === 2) {
            router.replace('/(tabs)');
            setTimeout(() => {
              router.push({
                pathname: '/(tabs)/addlink',
                params
              });
            }, 100);
          }
          // Third try: Navigate with replace
          else {
            router.replace({
              pathname: '/(tabs)/addlink',
              params
            });
          }
          
        } catch (error) {
          // If this attempt failed and we haven't reached max attempts, try again
          if (attempt < maxAttempts) {
            tryNavigation(attempt + 1);
          }
        }
      }, delay);
    };
    
    tryNavigation();
  };

  // Handle different types of shared content
  if (content.url && content.url.startsWith('http')) {
    navigateToAddLink(content.url, 'url');
  } else if (content.image) {
    // Handle shared images - could be file URI or URL
    navigateToAddLink(content.image, 'image');
  } else if (content.text) {
    // Check if text contains a URL
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const matches = content.text.match(urlRegex);
    if (matches && matches.length > 0) {
      navigateToAddLink(matches[0], 'url');
    }
  }
};

export const setupShareIntents = () => {
  try {
    // Check if ShareMenu is available and properly initialized
    if (!ShareMenu) {
      return;
    }

    // Handle default export vs named export
    const shareMenuInstance = ShareMenu.default || ShareMenu;
    
    if (!shareMenuInstance || typeof shareMenuInstance.getInitialShare !== 'function') {
      return;
    }

    // Handle share menu intents
    shareMenuInstance.getInitialShare((share: any) => {
      if (share?.data) {
        // Determine content type and handle accordingly
        const content: SharedContent = {};
        
        if (share.mimeType && share.mimeType.startsWith('image/')) {
          content.image = share.data;
          content.mimeType = share.mimeType;
          content.type = 'image';
        } else if (share.data && typeof share.data === 'string') {
          content.text = share.data;
          content.type = 'text';
        }
        
        handleSharedContent(content);
      }
    });

    // Listen for share intents
    shareMenuInstance.addNewShareListener((share: any) => {
      if (share?.data) {
        // Determine content type and handle accordingly
        const content: SharedContent = {};
        
        if (share.mimeType && share.mimeType.startsWith('image/')) {
          content.image = share.data;
          content.mimeType = share.mimeType;
          content.type = 'image';
        } else if (share.data && typeof share.data === 'string') {
          content.text = share.data;
          content.type = 'text';
        }
        
        handleSharedContent(content);
      }
    });

  } catch (error) {
    // Failed to setup share intents
  }
};

export const setupDeepLinking = () => {
  const handleDeepLink = (url: string) => {
    const parsedUrl = Linking.parse(url);
    
    // Handle both the app scheme and linkverse scheme
    if (parsedUrl.scheme === 'linkverse' || parsedUrl.scheme === 'com.save.linkverse') {
      // Handle custom scheme URLs
      if (parsedUrl.path === '/add' && parsedUrl.queryParams?.url) {
        const sharedUrl = parsedUrl.queryParams.url as string;
        // Much faster navigation
        setTimeout(() => {
          try {
            // First navigate to tabs to ensure layout is ready
            router.replace('/(tabs)');
            setTimeout(() => {
              router.push({
                pathname: '/(tabs)/addlink',
                params: { sharedUrl }
              });
            }, 100); // Reduced from 500ms to 100ms
          } catch (error) {
            // Failed to navigate via deep link
          }
        }, 200); // Reduced from 1000ms to 200ms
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
  }).catch((error) => {
    // Failed to get initial URL
  });

  // Setup share intents
  setupShareIntents();
};
