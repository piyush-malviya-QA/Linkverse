import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkStaleLinks } from './linkCheckerScheduler';
import { syncNow } from './sync/syncEngine';
import { refreshExpiringImages } from './refreshLinkImage';
import { getCachedIsPro } from '../components/SubscriptionProvider';

const TASK_NAME = 'LINKVERSE_STALE_LINK_CHECK';

async function backgroundTask(): Promise<BackgroundTask.BackgroundTaskResult> {
  try {
    // Catch-up sync while the app is backgrounded/closed (best-effort; the OS
    // throttles this task). Realtime + foreground sync cover the common cases;
    // this is the backstop so a long-closed device converges on the next run.
    await syncNow().catch(() => {});

    // Expired preview images (signed Instagram/fbcdn URLs) are refreshed for
    // every user, not just Pro, so this runs before the gate below.
    await refreshExpiringImages({ deadlineMs: 10_000 }).catch(() => {});

    // Dead-link monitoring is Pro-only. Checked here (not just at the
    // Settings toggle) so a stale `settings_bg_checks_enabled: 'true'` left
    // over from before a downgrade can't keep this running for a free user.
    if (!getCachedIsPro()) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const bgChecksEnabled = await AsyncStorage.getItem('settings_bg_checks_enabled');
    if (bgChecksEnabled === 'false') {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const deadNotifEnabled = await AsyncStorage.getItem('settings_deadlink_notifications_enabled');
    const notifyOnDead = deadNotifEnabled !== 'false';

    await checkStaleLinks({
      now: new Date(),
      deadlineMs: 25_000,
      notifyOnDead,
    });

    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.error('Background task error:', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}

export async function registerBackgroundTask(): Promise<void> {
  TaskManager.defineTask(TASK_NAME, backgroundTask);

  try {
    await BackgroundTask.registerTaskAsync(TASK_NAME, {
      minimumInterval: 1440,
    });
  } catch (e) {
    console.warn('[backgroundLinkChecker] failed to register background task:', e);
  }
}

export async function unregisterBackgroundTask(): Promise<void> {
  await BackgroundTask.unregisterTaskAsync(TASK_NAME);
}
