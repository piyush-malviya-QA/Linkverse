import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

// expo-notifications is unavailable in Expo Go on Android SDK 53+, so load it
// defensively the same way app/_layout.tsx does.
let Notifications: typeof import('expo-notifications') | null = null;
try {
  Notifications = require('expo-notifications');
} catch {
  // no-op — push is an optional opt-in
}

const CACHE_KEY = 'push_token_cached';

function getProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants as any)?.easConfig?.projectId
  );
}

/**
 * Register the current device's Expo push token against the signed-in Supabase
 * user. Safe to call repeatedly — it no-ops when nothing has changed and
 * swallows every error, because push is a non-fatal opt-in.
 */
export async function registerPushToken(): Promise<void> {
  try {
    // 1. Skip in Expo Go — no native push credentials there.
    if (Constants.appOwnership === 'expo') return;
    if (!Notifications) return;

    // 2. Require a signed-in user.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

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
    const { data: token } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    if (!token) return;

    // 5. Skip the upsert if the token is unchanged for this user.
    const cached = await SecureStore.getItemAsync(CACHE_KEY);
    if (cached === `${user.id}:${token}`) return;

    // 6. Upsert into push_tokens (unique on user_id + token).
    const { error } = await supabase.from('push_tokens').upsert(
      {
        user_id: user.id,
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,token' },
    );
    if (error) return;

    // 7. Cache on success.
    await SecureStore.setItemAsync(CACHE_KEY, `${user.id}:${token}`);
  } catch {
    // Push registration is best-effort — never surface failures to the user.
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
  } catch {
    // best-effort cleanup
  }
}
