import { Alert, Share } from 'react-native';
import { Link } from '../interfaces/interfaces';
import { UserProfile } from './qrFriendSystem';

// Share a link with a friend
export const shareLinkWithFriend = async (link: Link, friend: UserProfile) => {
  try {
    // Create shareable content
    const shareContent = {
      title: `${friend.display_name || friend.name} shared a link with you`,
      message: `Check out this link: ${link.title}\n\n${link.description || ''}\n\n${link.url}\n\nShared via LinkVerse`,
    };

    // Use device's native sharing
    await Share.share(shareContent);

    return true;
  } catch (error) {
    Alert.alert('Error', 'Failed to share link');
    return false;
  }
};

// Create a new link with friend attribution
export const createSharedLink = (originalLink: Link, sharedBy: UserProfile): Link => {
  return {
    ...originalLink,
    id: `shared_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    createdAt: new Date().toISOString(),
    sharedBy: {
      id: sharedBy.id,
      name: sharedBy.display_name || sharedBy.name,
      username: sharedBy.username,
      sharedAt: new Date().toISOString(),
    },
  };
};

// Generate a QR code for link sharing
export const generateLinkQRData = async (link: Link): Promise<string | null> => {
  try {
    const qrData = {
      app: 'linkverse',
      type: 'link',
      version: '1.0',
      link: {
        id: link.id,
        url: link.url,
        title: link.title,
        description: link.description,
        sharedBy: link.sharedBy,
      },
      timestamp: Date.now(),
    };

    return JSON.stringify(qrData);
  } catch (error) {
    return null;
  }
};

// Parse a shared link QR code
export const parseLinkQRData = (qrString: string): any | null => {
  try {
    const data = JSON.parse(qrString);
    
    // Validate it's a LinkVerse link QR code
    if (data.app !== 'linkverse' || data.type !== 'link' || !data.link) {
      return null;
    }

    return data;
  } catch (error) {
    return null;
  }
};

// Check if a link was shared by a friend
export const isSharedLink = (link: Link): boolean => {
  return !!link.sharedBy;
};

// Get the display name for who shared the link
export const getSharedByDisplayName = (link: Link): string | null => {
  if (!link.sharedBy) return null;
  return link.sharedBy.name || link.sharedBy.username || 'A friend';
};

// Format the shared date
export const formatSharedDate = (link: Link): string | null => {
  if (!link.sharedBy?.sharedAt) return null;
  
  const sharedDate = new Date(link.sharedBy.sharedAt);
  const now = new Date();
  const diffInHours = Math.floor((now.getTime() - sharedDate.getTime()) / (1000 * 60 * 60));
  
  if (diffInHours < 1) return 'Just now';
  if (diffInHours < 24) return `${diffInHours}h ago`;
  if (diffInHours < 168) return `${Math.floor(diffInHours / 24)}d ago`;
  
  return sharedDate.toLocaleDateString();
};
