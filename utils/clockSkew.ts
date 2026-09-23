import AsyncStorage from '@react-native-async-storage/async-storage';

// Correction applied to locally-stamped LWW timestamps (`updated_at`) so a
// device with a wrong system clock doesn't always win or always lose sync
// conflicts (plan §8.5) — without this, `applyRow`'s LWW compare
// (`remote.updated_at >= local.updated_at`) is only as trustworthy as every
// device's clock, and phones drift or get set wrong more often than you'd
// think. This is "the 80% fix" the plan calls for: correcting locally-stamped
// timestamps by a measured offset, not making the server the sole authority
// for updated_at (a larger redesign, not needed now).
//
// Persisted so the offset is available to writes that happen between syncs,
// including right after a cold start before the first sync of the session
// has run.
const STORAGE_KEY = 'lv-clock-skew-ms';

let skewMs = 0;
let loaded = false;
let loadPromise: Promise<void> | null = null;

function load(): Promise<void> {
  if (!loadPromise) {
    loadPromise = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const parsed = raw ? Number(raw) : 0;
        skewMs = Number.isFinite(parsed) ? parsed : 0;
      })
      .catch(() => {})
      .finally(() => { loaded = true; });
  }
  return loadPromise;
}

// Kick off the load at module init. getClockSkewMs() is called from
// synchronous SQL-binding code (db.ts's nowIso()), so it can't await this —
// before it resolves, skew reads as 0 (today's behaviour), the safe default.
void load();

export function getClockSkewMs(): number {
  return skewMs;
}

export async function setClockSkewMs(ms: number): Promise<void> {
  skewMs = ms;
  loaded = true;
  await AsyncStorage.setItem(STORAGE_KEY, String(Math.round(ms))).catch(() => {});
}

/** Exposed for tests/diagnostics — true once the persisted value (or lack
 * thereof) has been loaded into memory. */
export function isClockSkewLoaded(): boolean {
  return loaded;
}
