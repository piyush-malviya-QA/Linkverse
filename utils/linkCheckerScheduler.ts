import { getLinks, updateLink } from './db';
import { checkUrlStatus } from './urlResolver';
import { Link } from '../interfaces/interfaces';
import i18n from '../locales';

let Notifications: typeof import('expo-notifications') | null = null;
try {
  Notifications = require('expo-notifications');
} catch {
  // expo-notifications unavailable in this environment (e.g. Expo Go on Android SDK 53+)
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 5;
const INITIAL_DELAY_MS = 1000;
const BACKOFF_MULTIPLIER = 2;

export async function checkStaleLinks(options: {
  now: Date;
  deadlineMs: number;
  notifyOnDead: boolean;
}): Promise<{ deadCount: number; totalChecked: number }> {
  const { now, deadlineMs, notifyOnDead } = options;

  const links = await getLinks();
  const deadline = now.getTime() + deadlineMs;

  const stale = links.filter(link => {
    if (link.ignored) return false;
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now.getTime() - lastChecked > SEVEN_DAYS_MS;
  });

  if (stale.length === 0) return { deadCount: 0, totalChecked: 0 };

  // Shuffle for uniform coverage across the link library each run
  for (let i = stale.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [stale[i], stale[j]] = [stale[j], stale[i]];
  }

  let newDeadCount = 0;
  let totalChecked = 0;
  let delayMs = INITIAL_DELAY_MS;
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;

    const batch = stale.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async link => {
        try {
          const { status, errorDetail } = await checkUrlStatus(link.url);
          const statusChanged = (link.status ?? 'unknown') !== status;
          const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
          const longOverdue = now.getTime() - lastChecked > THIRTY_DAYS_MS;

          if (statusChanged || longOverdue) {
            const changes: Partial<Link> = { lastCheckedAt: new Date().toISOString() };
            if (statusChanged) {
              changes.status = status;
              changes.errorDetail = errorDetail;
            }
            await updateLink(link.id, changes);
          }

          if (status === 'dead' && link.status !== 'dead') newDeadCount++;
          totalChecked++;
        } catch (error) {
          console.error('Failed to check link:', link.id, error);
        }
      })
    );

    if (i + BATCH_SIZE < stale.length) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
      delayMs *= BACKOFF_MULTIPLIER;
    }
  }

  if (notifyOnDead && newDeadCount > 0 && Notifications) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: i18n.t('notifications.linksWentDead'),
        body: i18n.t('notifications.deadLinkBody', { count: newDeadCount }),
        data: { type: 'deadLinks', count: newDeadCount },
      },
      trigger: null,
    });
  }

  return { deadCount: newDeadCount, totalChecked };
}
