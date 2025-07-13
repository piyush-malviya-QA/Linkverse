import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

export interface SharedContent {
  text?: string;
  url?: string;
  type: 'text' | 'url' | 'unknown';
}

export const getSharedContent = async (): Promise<SharedContent | null> => {
  try {
    // Get the initial URL when app is opened
    const initialUrl = await Linking.getInitialURL();
    
    if (!initialUrl) {
      return null;
    }

    // Parse the URL to extract shared content
    const parsed = Linking.parse(initialUrl);
    
    // Check for shared text or URL in query parameters
    const sharedText = parsed.queryParams?.text as string;
    const sharedUrl = parsed.queryParams?.url as string;
    
    if (sharedText) {
      // Check if the shared text contains a URL
      const urlRegex = /(https?:\/\/[^\s]+)/g;
      const urlMatch = sharedText.match(urlRegex);
      
      if (urlMatch && urlMatch[0]) {
        return {
          text: sharedText,
          url: urlMatch[0],
          type: 'url'
        };
      }
      
      return {
        text: sharedText,
        type: 'text'
      };
    }
    
    if (sharedUrl) {
      return {
        url: sharedUrl,
        type: 'url'
      };
    }
    
    return null;
  } catch (error) {
    console.error('Error getting shared content:', error);
    return null;
  }
};

export const extractUrlFromText = (text: string): string | null => {
  if (!text || typeof text !== 'string') {
    return null;
  }
  
  // More comprehensive URL regex that handles various URL formats
  const urlRegex = /(https?:\/\/(?:[-\w.])+(?:\:[0-9]+)?(?:\/(?:[\w\/_.])*)?(?:\?(?:[\w&=%.])*)?(?:\#(?:[\w.])*)?)/gi;
  const match = text.match(urlRegex);
  
  if (match && match[0]) {
    // Clean up the URL by removing trailing punctuation that might not be part of the URL
    let url = match[0];
    // Remove trailing punctuation like periods, commas, etc.
    url = url.replace(/[.,;:!?]+$/, '');
    return url;
  }
  
  return null;
};

export const isValidUrl = (url: string): boolean => {
  if (!url || typeof url !== 'string' || url.trim() === '') {
    return false;
  }
  
  try {
    const urlObj = new URL(url.trim());
    return urlObj.protocol === 'http:' || urlObj.protocol === 'https:';
  } catch {
    return false;
  }
};