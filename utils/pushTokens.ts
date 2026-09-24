import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { supabase, SUPABASE_URL } from './supabase';
import { getAppId } from './idGenerator';
import { capture } from './sentry';
import { getSyncAccess, isSyncAllowed } from './sync/syncAccess';

// expo-notifications is unavailable in Expo Go on Android SDK 53+, so load it
// defensively the same way app/_layout.tsx does.
let Notifications: typeof import('expo-notifications') | null = null;
try {
  Notifications = require('expo-notifications');
} catch {
  // no-op — push is an optional opt-in
}

// Keyed by project so a cache written against a previous Supabase project
// can't suppress registration on the current one.
const PROJECT_REF = SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0];
const CACHE_KEY = `push_token_cached_${PROJECT_REF}`;
const LEGACY_CACHE_KEY = 'push_token_cached';
let verifiedThisLaunch = false;

function fail(step: string, err: unknown): void {
  capture(err, { domain: 'push-token', extra: { step } });
}

function getProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants as any)?.easConfig?.projectId
  );
}

/**
 * Register the current device's Expo push token against the signed-in Supabase
 * user. Push tokens only exist to wake devices for sync, so this does nothing
 * unless the account is syncing (Pro + storage consent); SyncProvider calls it
 * when sync turns on. Safe to call repeatedly: it no-ops when nothing has changed. Failures
 * never reach the user (push is optional) but are reported to Sentry, since a
 * silent failure here means other devices can never wake this one.
 */
export async function registerPushToken(): Promise<void> {
  try {
    // 1. Skip in Expo Go — no native push credentials there.
    if (Constants.appOwnership === 'expo') return;
    if (!Notifications) return;
    // Free / no consent: stop before any request.
    if (!isSyncAllowed(getSyncAccess()?.userId)) return;

    // 2. Require a signed-in user.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    if (!isSyncAllowed(user.id)) return;

    // 3. Require granted permission.
    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return;

    // 4. Fetch the Expo push token.
    const projectId = getProjectId();
    let token: string | undefined;
    try {
      token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    } catch (e) {
      fail('get-token', e);
      return;
    }
    if (!token) return;
    const deviceId = await getAppId();

    // 5. Skip the upsert if the token is unchanged for this user, but confirm
    //    once per launch that the server row still exists (it can be removed
    //    server-side, e.g. by a project move or token cleanup).
    const cached = await SecureStore.getItemAsync(CACHE_KEY);
    if (cached === `${user.id}:${token}`) {
      if (verifiedThisLaunch) return;
      const { count, error } = await supabase
        .from('push_tokens')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('token', token);
      if (!error && (count ?? 0) > 0) {
        verifiedThisLaunch = true;
        return;
      }
    }

    // 6. Upsert into push_tokens (unique on user_id + token).
    const { error } = await supabase.from('push_tokens').upsert(
      {
        user_id: user.id,
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        device_id: deviceId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,token' },
    );
    if (error) {
      fail('upsert', error);
      return;
    }

    // 7. Cache on success.
    await SecureStore.setItemAsync(CACHE_KEY, `${user.id}:${token}`);
    verifiedThisLaunch = true;
  } catch (e) {
    fail('register', e);
  }
}

/**
 * Remove this device's push token from Supabase and clear the local cache.
 * Call on sign-out. Errors are swallowed.
 */
export async function unregisterPushToken(): Promise<void> {
  try {
    const cached = await SecureStore.getItemAsync(CACHE_KEY);
    if (cached) {
      const colonIdx = cached.indexOf(':');
      const userId = colonIdx > 0 ? cached.slice(0, colonIdx) : null;
      const token = colonIdx > 0 ? cached.slice(colonIdx + 1) : cached;
      let query = supabase.from('push_tokens').delete().eq('token', token);
      if (userId) query = query.eq('user_id', userId);
      await query;
    }
    await SecureStore.deleteItemAsync(CACHE_KEY);
    await SecureStore.deleteItemAsync(LEGACY_CACHE_KEY);
    verifiedThisLaunch = false;
  } catch {
    // best-effort cleanup
  }
}
