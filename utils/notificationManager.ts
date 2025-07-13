import { Platform } from 'react-native';

// Conditional import with fallback
let Notifications: any = null;
let isNotificationsAvailable = false;

try {
  Notifications = require('expo-notifications');
  isNotificationsAvailable = true;
  
  // Configure notification behavior only if available
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  
  console.log('expo-notifications loaded successfully');
} catch (error) {
  console.warn('expo-notifications not available, using fallback system:', error instanceof Error ? error.message : 'Unknown error');
  isNotificationsAvailable = false;
}

// Fallback notification system for when expo-notifications is not available
class FallbackNotificationSystem {
  private notifications: Array<{
    id: string;
    title: string;
    body: string;
    data: any;
    timestamp: number;
  }> = [];

  async scheduleNotification(content: any): Promise<string> {
    const id = Date.now().toString();
    const notification = {
      id,
      title: content.title,
      body: content.body,
      data: content.data || {},
      timestamp: Date.now(),
    };
    
    this.notifications.push(notification);
    
    // Log the notification instead of showing it
    console.log(`📱 NOTIFICATION: ${content.title}`);
    console.log(`   ${content.body}`);
    
    // Auto-remove after 5 seconds to simulate dismissal
    setTimeout(() => {
      this.notifications = this.notifications.filter(n => n.id !== id);
    }, 5000);
    
    return id;
  }

  async dismissNotification(id: string): Promise<void> {
    this.notifications = this.notifications.filter(n => n.id !== id);
    console.log(`📱 Notification ${id} dismissed`);
  }

  async dismissAllNotifications(): Promise<void> {
    this.notifications = [];
    console.log('📱 All notifications dismissed');
  }

  addNotificationResponseReceivedListener(listener: any) {
    // Return a mock subscription
    return {
      remove: () => console.log('Notification response listener removed')
    };
  }

  addNotificationReceivedListener(listener: any) {
    // Return a mock subscription
    return {
      remove: () => console.log('Notification received listener removed')
    };
  }
}

const fallbackSystem = new FallbackNotificationSystem();

export interface NotificationData extends Record<string, unknown> {
  url?: string;
  linkId?: string;
  title?: string;
  domain?: string;
  category?: string;
  action?: 'processing' | 'success' | 'error' | 'queued';
  queuePosition?: number;
  queueLength?: number;
  error?: string;
}

export class NotificationManager {
  private static instance: NotificationManager;
  private isInitialized = false;

  static getInstance(): NotificationManager {
    if (!NotificationManager.instance) {
      NotificationManager.instance = new NotificationManager();
    }
    return NotificationManager.instance;
  }

  async initialize(): Promise<boolean> {
    if (this.isInitialized) return true;

    try {
      // Check if running on physical device (notifications work better on real devices)
      if (Platform.OS === 'web') {
        console.log('Notifications not supported on web, using fallback');
        this.isInitialized = true;
        return true;
      }

      // If expo-notifications is not available, use fallback system
      if (!isNotificationsAvailable || !Notifications) {
        console.log('Using fallback notification system');
        this.isInitialized = true;
        return true;
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        console.log('Notification permissions not granted, using fallback system');
        // Continue with fallback system
        this.isInitialized = true;
        return true;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('share-processing', {
          name: 'Share Processing',
          importance: Notifications.AndroidImportance.DEFAULT,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#6D28D9',
          description: 'Notifications for shared link processing',
        });

        await Notifications.setNotificationChannelAsync('share-success', {
          name: 'Share Success',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250],
          lightColor: '#10B981',
          description: 'Notifications for successfully processed links',
        });

        await Notifications.setNotificationChannelAsync('share-error', {
          name: 'Share Error',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250, 250, 250],
          lightColor: '#EF4444',
          description: 'Notifications for share processing errors',
        });
      }

      this.isInitialized = true;
      console.log('Notification manager initialized with expo-notifications');
      return true;
    } catch (error) {
      console.error('Error initializing notifications, falling back to console logging:', error);
      // Fall back to console logging
      this.isInitialized = true;
      return true;
    }
  }

  async showProcessingNotification(url: string, queuePosition?: number): Promise<string | null> {
    if (!this.isInitialized) {
      console.log('Notification manager not initialized, skipping notification');
      return null;
    }

    try {
      const domain = new URL(url).hostname;
      const queueText = queuePosition && queuePosition > 1
        ? ` (${queuePosition} in queue)`
        : '';

      const content = {
        title: 'LinkVerse - Processing Link',
        body: `Processing link from ${domain}${queueText}...`,
        data: {
          url,
          action: 'processing',
          domain,
          queuePosition
        } as NotificationData,
        sound: false,
      };

      // Use expo-notifications if available, otherwise use fallback
      if (isNotificationsAvailable && Notifications) {
        const notificationId = await Notifications.scheduleNotificationAsync({
          content,
          trigger: null,
        });
        return notificationId;
      } else {
        return await fallbackSystem.scheduleNotification(content);
      }
    } catch (error) {
      console.error('Error showing processing notification:', error);
      // Fallback to console log
      console.log(`📱 Processing link from ${new URL(url).hostname}...`);
      return null;
    }
  }

  async showSuccessNotification(
    linkTitle: string,
    domain: string,
    linkId: string,
    category: string
  ): Promise<string | null> {
    if (!this.isInitialized) {
      console.log('Notification manager not initialized, skipping notification');
      return null;
    }

    try {
      const content = {
        title: 'Link Saved Successfully! ✅',
        body: `"${linkTitle}" from ${domain} saved to ${category}`,
        data: {
          linkId,
          title: linkTitle,
          domain,
          category,
          action: 'success'
        } as NotificationData,
      };

      // Use expo-notifications if available, otherwise use fallback
      if (isNotificationsAvailable && Notifications) {
        const notificationId = await Notifications.scheduleNotificationAsync({
          content,
          trigger: null,
        });
        return notificationId;
      } else {
        return await fallbackSystem.scheduleNotification(content);
      }
    } catch (error) {
      console.error('Error showing success notification:', error);
      // Fallback to console log
      console.log(`📱 Link saved: "${linkTitle}" from ${domain}`);
      return null;
    }
  }

  async showErrorNotification(url: string, error: string): Promise<string | null> {
    if (!this.isInitialized) {
      console.log('Notification manager not initialized, skipping notification');
      return null;
    }

    try {
      const domain = new URL(url).hostname;

      const content = {
        title: 'Failed to Process Link ❌',
        body: `Could not process link from ${domain}. Tap to retry.`,
        data: {
          url,
          action: 'error',
          domain,
          error
        } as NotificationData,
      };

      // Use expo-notifications if available, otherwise use fallback
      if (isNotificationsAvailable && Notifications) {
        const notificationId = await Notifications.scheduleNotificationAsync({
          content,
          trigger: null,
        });
        return notificationId;
      } else {
        return await fallbackSystem.scheduleNotification(content);
      }
    } catch (error) {
      console.error('Error showing error notification:', error);
      // Fallback to console log
      console.log(`📱 Failed to process link from ${new URL(url).hostname}`);
      return null;
    }
  }

  async showQueuedNotification(queueLength: number): Promise<string | null> {
    try {
      const content = {
        title: 'Links Queued for Processing',
        body: `${queueLength} links are being processed in the background`,
        data: {
          action: 'queued',
          queueLength
        } as NotificationData,
        sound: false,
      };

      // Use expo-notifications if available, otherwise use fallback
      if (isNotificationsAvailable && Notifications) {
        const notificationId = await Notifications.scheduleNotificationAsync({
          content,
          trigger: null,
        });
        return notificationId;
      } else {
        return await fallbackSystem.scheduleNotification(content);
      }
    } catch (error) {
      console.error('Error showing queued notification:', error);
      // Fallback to console log
      console.log(`📱 ${queueLength} links queued for processing`);
      return null;
    }
  }

  async updateNotification(
    notificationId: string, 
    title: string, 
    body: string, 
    data?: NotificationData
  ): Promise<void> {
    try {
      if (isNotificationsAvailable && Notifications) {
        await Notifications.scheduleNotificationAsync({
          identifier: notificationId,
          content: {
            title,
            body,
            data: data || {},
          },
          trigger: null,
        });
      } else {
        console.log(`📱 UPDATE: ${title} - ${body}`);
      }
    } catch (error) {
      console.error('Error updating notification:', error);
    }
  }

  async dismissNotification(notificationId: string): Promise<void> {
    try {
      if (isNotificationsAvailable && Notifications) {
        await Notifications.dismissNotificationAsync(notificationId);
      } else {
        await fallbackSystem.dismissNotification(notificationId);
      }
    } catch (error) {
      console.error('Error dismissing notification:', error);
    }
  }

  async dismissAllNotifications(): Promise<void> {
    try {
      if (isNotificationsAvailable && Notifications) {
        await Notifications.dismissAllNotificationsAsync();
      } else {
        await fallbackSystem.dismissAllNotifications();
      }
    } catch (error) {
      console.error('Error dismissing all notifications:', error);
    }
  }

  // Handle notification responses (when user taps notification)
  addNotificationResponseListener(
    listener: (response: any) => void
  ): any {
    if (isNotificationsAvailable && Notifications) {
      return Notifications.addNotificationResponseReceivedListener(listener);
    } else {
      return fallbackSystem.addNotificationResponseReceivedListener(listener);
    }
  }

  // Handle notifications received while app is in foreground
  addNotificationReceivedListener(
    listener: (notification: any) => void
  ): any {
    if (isNotificationsAvailable && Notifications) {
      return Notifications.addNotificationReceivedListener(listener);
    } else {
      return fallbackSystem.addNotificationReceivedListener(listener);
    }
  }
}

export const notificationManager = NotificationManager.getInstance();