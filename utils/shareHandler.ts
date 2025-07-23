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
  console.log('Handling shared content:', content);
  
  const navigateToAddLink = (url: string, contentType: 'url' | 'image' = 'url') => {
    console.log('Attempting to navigate to addlink with URL:', url, 'Type:', contentType);
    
    // Try multiple navigation strategies to ensure reliability
    const tryNavigation = (attempt: number = 1) => {
      const maxAttempts = 3;
      // Increased initial delay and incremental delays to ensure app is mounted
      const baseDelay = 1000; // Start with 1 second delay
      const delay = baseDelay + (attempt * 500); // Increasing delay for each attempt
      
      setTimeout(() => {
        try {
          console.log(`Navigation attempt ${attempt} for URL:`, url);
          
          // Navigation params include content type for better handling
          const params = { 
            sharedUrl: url,
            contentType: contentType
          };
          
          // First try: Navigate to tabs first to ensure layout is mounted
          if (attempt === 1) {
            router.replace('/(tabs)');
            setTimeout(() => {
              router.push({
                pathname: '/(tabs)/addlink',
                params
              });
            }, 500);
          }
          // Second try: Direct navigation with replace
          else if (attempt === 2) {
            router.replace({
              pathname: '/(tabs)/addlink',
              params
            });
          }
          // Third try: Navigate to home first, then to addlink
          else {
            router.replace('/');
            setTimeout(() => {
              router.push({
                pathname: '/(tabs)/addlink',
                params
              });
            }, 500);
          }
          
        } catch (error) {
          console.error(`Navigation attempt ${attempt} failed:`, error);
          
          // If this attempt failed and we haven't reached max attempts, try again
          if (attempt < maxAttempts) {
            tryNavigation(attempt + 1);
          } else {
            console.error('All navigation attempts failed for URL:', url);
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
      console.log('Initial share received:', share);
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
      console.log('New share received:', share);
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

    console.log('Share intents setup completed');
  } catch (error) {
    console.warn('Failed to setup share intents:', error);
  }
};

export const setupDeepLinking = () => {
  const handleDeepLink = (url: string) => {
    console.log('Handling deep link:', url);
    const parsedUrl = Linking.parse(url);
    
    // Handle both the app scheme and linkverse scheme
    if (parsedUrl.scheme === 'linkverse' || parsedUrl.scheme === 'com.save.linkverse') {
      // Handle custom scheme URLs
      if (parsedUrl.path === '/add' && parsedUrl.queryParams?.url) {
        const sharedUrl = parsedUrl.queryParams.url as string;
        // Use longer delay to ensure app is fully mounted
        setTimeout(() => {
          try {
            // First navigate to tabs to ensure layout is ready
            router.replace('/(tabs)');
            setTimeout(() => {
              router.push({
                pathname: '/(tabs)/addlink',
                params: { sharedUrl }
              });
            }, 500);
          } catch (error) {
            console.error('Failed to navigate via deep link:', error);
          }
        }, 1000);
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
    console.error('Failed to get initial URL:', error);
  });

  // Setup share intents
  setupShareIntents();
};
