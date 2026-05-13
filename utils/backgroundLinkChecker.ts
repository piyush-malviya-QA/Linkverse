import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLinks, updateLink, getEligibleResurfaceLinks } from './db';
import { checkLinkStatus } from './linkChecker';
import { Link } from '../interfaces/interfaces';

const TASK_NAME = 'LINKVERSE_STALE_LINK_CHECK';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DEADLINE_OFFSET_MS = 25_000;

async function repingStaleLinks(links: Link[]): Promise<number> {
  const now = Date.now();
  const stale = links.filter(link => {
    if (link.ignored) return false;
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now - lastChecked > SEVEN_DAYS_MS;
  });
  if (stale.length === 0) return 0;

  const BATCH_SIZE = 5;
  const DELAY_MS = 1000;
  const deadline = now + DEADLINE_OFFSET_MS;

  let newDeadCount = 0;

  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;

    const batch = stale.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async link => {
        try {
          const { status } = await checkLinkStatus(link.url);
          const lastCheckedAt = new Date().toISOString();
          const changes: Partial<Link> = { lastCheckedAt };
          if ((link.status ?? 'unknown') !== status) changes.status = status;
          if (status === 'dead' && link.status !== 'dead') newDeadCount++;
          await updateLink(link.id, changes);
        } catch (error) {
          console.error('Failed to check link:', link.id, error);
        }
      })
    );
    if (i + BATCH_SIZE < stale.length) {
      await new Promise(resolve => setTimeout(resolve, DELAY_MS));
    }
  }

  return newDeadCount;
}

async function backgroundTask(): Promise<BackgroundTask.BackgroundTaskResult> {
  try {
    const links = await getLinks();
    const deadCount = await repingStaleLinks(links);

    if (deadCount > 0) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Links went dead',
          body: `${deadCount} link${deadCount > 1 ? 's' : ''} you saved ${deadCount > 1 ? 'are' : 'is'} no longer reachable.`,
          data: { type: 'deadLinks', count: deadCount },
        },
        trigger: null,
      });
    }

    const now = new Date();
    let eligibleLinks: Link[] = [];
    try {
      eligibleLinks = await getEligibleResurfaceLinks(now);
    } catch {
      eligibleLinks = [];
    }

    if (eligibleLinks.length > 0) {
      const lastNotified = await AsyncStorage.getItem('last_resurface_notification');
      const oneDayMs = 24 * 60 * 60 * 1000;
      const shouldNotify = !lastNotified || (now.getTime() - new Date(lastNotified).getTime() > oneDayMs);

      if (shouldNotify) {
        const count = eligibleLinks.length;
        const s = count > 1 ? 's' : '';

        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Hey, check out your saved links',
            body: `You have ${count} link${s} waiting in your collections — don't forget them!`,
            data: { type: 'resurface', count },
          },
          trigger: null,
        });

        await AsyncStorage.setItem('last_resurface_notification', now.toISOString());
      }
    }

    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.error('Background task error:', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}

export async function registerBackgroundTask(): Promise<void> {
  TaskManager.defineTask(TASK_NAME, backgroundTask);

  await BackgroundTask.registerTaskAsync(TASK_NAME, {
    minimumInterval: 1440,
  });
}

export async function unregisterBackgroundTask(): Promise<void> {
  await BackgroundTask.unregisterTaskAsync(TASK_NAME);
}