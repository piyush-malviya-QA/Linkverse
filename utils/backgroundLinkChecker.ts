import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { getLinks, updateLink } from './db';
import { checkLinkStatus } from './linkChecker';
import { Link } from '../interfaces/interfaces';

const TASK_NAME = 'LINKVERSE_STALE_LINK_CHECK';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function repingStaleLinks(links: Link[]): Promise<void> {
  const now = Date.now();
  const stale = links.filter(link => {
    const lastChecked = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    return now - lastChecked > SEVEN_DAYS_MS;
  });
  if (stale.length === 0) return;

  const BATCH_SIZE = 5;
  const DELAY_MS = 1000;

  for (let i = 0; i < stale.length; i += BATCH_SIZE) {
    const batch = stale.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async link => {
        try {
          const { status } = await checkLinkStatus(link.url);
          const lastCheckedAt = new Date().toISOString();
          const changes: Partial<Link> = { lastCheckedAt };
          if ((link.status ?? 'unknown') !== status) changes.status = status;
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
}

async function backgroundTask(): Promise<BackgroundFetch.BackgroundFetchResult> {
  try {
    const links = await getLinks();
    await repingStaleLinks(links);
    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch (error) {
    console.error('Background fetch error:', error);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
}

export async function registerBackgroundTask(): Promise<void> {
  TaskManager.defineTask(TASK_NAME, backgroundTask);

  await BackgroundFetch.registerTaskAsync(TASK_NAME, {
    minimumInterval: 60 * 60 * 24,
    stopOnTerminate: false,
    startOnBoot: true,
  });
}

export async function unregisterBackgroundTask(): Promise<void> {
  await BackgroundFetch.unregisterTaskAsync(TASK_NAME);
}