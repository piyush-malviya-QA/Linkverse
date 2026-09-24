import * as Notifications from 'expo-notifications';
import { Link } from '../interfaces/interfaces';
import { updateLink } from './db';
import i18n from '../locales';
import { log } from './sentry';
import { getCachedIsPro } from '../components/SubscriptionProvider';

const MAX_PENDING = 60;

export async function scheduleLinkReminder(link: Link): Promise<string | null> {
  // Resurface reminders are Pro-only. Checked here so every call site
  // (quicksave, addlink, catch-up scheduling) is covered without editing each
  // one individually.
  if (!getCachedIsPro()) return null;
  if (!link.nextResurfaceAt) return null;

  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: i18n.t('notifications.timeToRead'),
        body: link.title.length > 100
          ? link.title.slice(0, 97) + '...'
          : link.title,
        data: { type: 'reminder', linkId: link.id },
      },
      trigger: {
        type: 'date' as any,
        date: new Date(link.nextResurfaceAt),
      },
    });

    if (link.id) {
      await updateLink(link.id, { notificationId });
    }

    return notificationId;
  } catch (error) {
    console.warn('Failed to schedule reminder notification:', (error as Error).message);
    return null;
  }
}

export async function cancelLinkReminder(link: Link): Promise<void> {
  if (!link.notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(link.notificationId);
  } catch (error) {
    console.warn('Failed to cancel reminder notification:', (error as Error).message);
  }
}

export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    console.warn('Failed to cancel all reminders:', (error as Error).message);
  }
}

export async function rescheduleOnIntervalAdvance(
  link: Link,
  newNextAt: Date,
): Promise<string | null> {
  await cancelLinkReminder(link);
  const updated: Link = { ...link, nextResurfaceAt: newNextAt.toISOString(), notificationId: undefined };
  return scheduleLinkReminder(updated);
}

export async function scheduleCatchupForExistingLinks(
  links: Link[],
): Promise<void> {
  const capped = links.slice(0, MAX_PENDING);
  let scheduled = 0;

  for (const link of capped) {
    const notifId = await scheduleLinkReminder(link);
    if (notifId) {
      scheduled++;
    }
  }

  if (scheduled > 0) {
    log(`[Catch-up] Scheduled ${scheduled} reminder notifications for existing links`);
  }
}
