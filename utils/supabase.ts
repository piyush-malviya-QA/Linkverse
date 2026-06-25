import { createClient } from '@supabase/supabase-js';
import { secureStorageAdapter } from './secureStorageAdapter';

// react-native-url-polyfill is imported globally in utils/polyfills.ts — no
// re-import needed here. Supabase relies on a working URL implementation.

// LinkVerse 2.0 Supabase project (ap-southeast-2).
// Values can be overridden via EAS Build secrets (EXPO_PUBLIC_*); the
// hardcoded fallbacks keep local dev working without a .env file.
export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://wiydzctrxqkwasmbouzt.supabase.co';
export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndpeWR6Y3RyeHFrd2FzbWJvdXp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIxMzc5NjgsImV4cCI6MjA5NzcxMzk2OH0.8BvDffiLMzp8OMlhP7y1ERmWUhQBA6upFmBcGeMzmjc';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: secureStorageAdapter,
    storageKey: 'sb-linkverse-auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
