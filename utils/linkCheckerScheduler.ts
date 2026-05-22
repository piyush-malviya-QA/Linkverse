import { getLinks, updateLink } from './db';
import { checkUrlStatus } from './urlResolver';
import { Link } from '../interfaces/interfaces';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

const LAST_CHECK_BATCH_KEY = 'last_check_batch';

export async function checkStaleLinks(options: {
  now: Date;
  deadlineMs: number;
  notifyOnDead: boolean;
}): Promise<{ deadCount: number; totalChecked: number }> {
  const { now, deadlineMs, notifyOnDead } = options;

  const lastBatchRaw = await AsyncStorage.getItem(LAST_CHECK_BATCH_KEY);
  if (lastBatchRaw) {
    const lastBatch = new Date(lastBatchRaw).getTime();
    if (now.getTime() - lastBatch < 30_000) {
      return { deadCount: 0, totalChecked: 0 };
    }
  }

  await AsyncStorage.setItem(LAST_CHECK_BATCH_KEY, now.toISOString());

  const links = await getLinks();
  const deadline = now.getTime() + deadlineMs;

  const stale = links.filter(link => {
    if (link.ignored) return false;
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now.getTime() - lastChecked > SEVEN_DAYS_MS;
  });

  if (stale.length === 0) return { deadCount: 0, totalChecked: 0 };

  let newDeadCount = 0;
  let totalChecked = 0;
  let delayMs = INITIAL_DELAY_MS;

  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;

    const batch = stale.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async link => {
        try {
          const { status } = await checkUrlStatus(link.url);
          const lastCheckedAt = new Date().toISOString();
          const changes: Partial<Link> = { lastCheckedAt };
          if ((link.status ?? 'unknown') !== status) changes.status = status;
          if (status === 'dead' && link.status !== 'dead') newDeadCount++;
          totalChecked++;
          await updateLink(link.id, changes);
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
        title: 'Links went dead',
        body: `${newDeadCount} link${newDeadCount > 1 ? 's' : ''} you saved ${newDeadCount > 1 ? 'are' : 'is'} no longer reachable.`,
        data: { type: 'deadLinks', count: newDeadCount },
      },
      trigger: null,
    });
  }

  return { deadCount: newDeadCount, totalChecked };
}
