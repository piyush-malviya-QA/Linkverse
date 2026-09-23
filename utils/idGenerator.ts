import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const APP_ID_KEY = 'linkverse_app_id';

const createSecureRandomPart = (length: number = 12): string => {
    const bytes = Crypto.getRandomValues(new Uint8Array(length));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').slice(0, length);
};

// Generate a unique app ID (runs once per app installation)
export const generateAppId = (): string => {
    const timestamp = Date.now().toString(36);
    const random = createSecureRandomPart(12);
    return `lv_${timestamp}_${random}`;
};

// Get or create the app ID
export const getAppId = async (): Promise<string> => {
    try {
        let appId = await AsyncStorage.getItem(APP_ID_KEY);
        if (!appId) {
            appId = generateAppId();
            await AsyncStorage.setItem(APP_ID_KEY, appId);
        }
        return appId;
    } catch (error) {
        // Fallback to generating a new one
        return generateAppId();
    }
};

/** Big-endian byte-array encoding of a JS timestamp (ms). Not done with
 * bitwise ops (`&`, `>>`) — those coerce to 32-bit ints in JS, which loses
 * data for a 48-bit value; plain division/modulo stays exact up to
 * Number.MAX_SAFE_INTEGER. */
function timestampToBytes(ms: number, byteCount: number): number[] {
    const out = new Array(byteCount);
    let v = ms;
    for (let i = byteCount - 1; i >= 0; i--) {
        out[i] = v % 256;
        v = Math.floor(v / 256);
    }
    return out;
}

/**
 * RFC 9562 UUIDv7: a 48-bit big-endian Unix-ms timestamp, then version/
 * variant bits, then random bits. Time-ordered — sorting ids sorts by
 * creation time, which gives dedupe (db.ts's pickSurvivor tiebreak) and any
 * future ordering-by-id a real, meaningful signal instead of the previous
 * scheme's per-device install-time prefix (not comparable across devices).
 */
function generateUuidV7(): string {
    const bytes = Crypto.getRandomValues(new Uint8Array(16));
    const tsBytes = timestampToBytes(Date.now(), 6);
    for (let i = 0; i < 6; i++) bytes[i] = tsBytes[i];

    bytes[6] = 0x70 | (bytes[6] & 0x0f); // version 7
    bytes[8] = 0x80 | (bytes[8] & 0x3f); // variant 10 (RFC 4122)

    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Generate a unique link id. Previously: appId + userId prefix + timestamp
 * + a per-user AsyncStorage counter + random suffix — three AsyncStorage
 * round trips per call for uniqueness random bits alone already provide,
 * and the counter's read-modify-write was a genuine race: two concurrent
 * calls (a bulk import, or the share-activity's separate process racing the
 * main app) could read the same counter value and mint duplicate ids. A
 * UUIDv7 needs no storage I/O and can't collide the same way.
 *
 * `userId` is kept as an accepted (now unused) parameter so existing call
 * sites (`generateLinkId()`, none of which actually pass one today) don't
 * need to change; ids from both the old and new scheme coexist in the same
 * `links.id` column, so any code that reasons about id ordering must not
 * assume every id in the table is one format or the other.
 */
export const generateLinkId = async (_userId?: string): Promise<string> => {
    try {
        return generateUuidV7();
    } catch (error) {
        // Fallback to a simple unique id if crypto is unavailable for some reason.
        return `lv_${Date.now()}_${createSecureRandomPart(12)}`;
    }
};

// Get app info for debugging
export const getAppInfo = async (): Promise<{ appId: string; timestamp: string }> => {
    const appId = await getAppId();
    return {
        appId,
        timestamp: new Date().toISOString()
    };
};
