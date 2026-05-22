import Constants from 'expo-constants';
import i18n from '../locales';

// expo-notifications remote push support was removed from Expo Go in SDK 53.
// All calls below are no-ops when running inside Expo Go.
const isExpoGo = Constants.appOwnership === 'expo';

type NotificationContent = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

type NotificationTrigger = { type: string; date: Date } | null;

export async function scheduleNotification(
  content: NotificationContent,
  trigger: NotificationTrigger,
): Promise<string | null> {
  if (isExpoGo) return null;
  try {
    const Notifications = await import('expo-notifications');
    return await Notifications.scheduleNotificationAsync({ content, trigger: trigger as any });
  } catch {
    return null;
  }
}

export async function cancelNotification(id: string): Promise<void> {
  if (isExpoGo) return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {}
}

export async function cancelAllNotifications(): Promise<void> {
  if (isExpoGo) return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {}
}

export async function setNotificationHandler(): Promise<void> {
  if (isExpoGo) return;
  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {}
}

export async function setAndroidNotificationChannel(): Promise<void> {
  if (isExpoGo) return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.setNotificationChannelAsync('default', {
      name: i18n.t('notifications.channelName'),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch {}
}

export async function requestNotificationPermissions(): Promise<void> {
  if (isExpoGo) return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.requestPermissionsAsync();
  } catch {}
}

export function addNotificationResponseListener(
  handler: (response: any) => void,
): { remove: () => void } {
  if (isExpoGo) return { remove: () => {} };
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Notifications = require('expo-notifications');
    return Notifications.addNotificationResponseReceivedListener(handler);
  } catch {
    return { remove: () => {} };
  }
}
