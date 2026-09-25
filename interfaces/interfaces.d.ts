export interface Link {
  id: string;
  url: string;
  originalUrl?: string;
  status: 'ok' | 'dead' | 'unknown';
  errorDetail?: 'auth_gated' | 'bot_blocked' | 'rate_limited'
    | 'bad_request' | 'timeout' | 'connection_failed';
  title: string;
  description: string;
  domain: string;
  platform?: string;
  image?: string;
  // ISO timestamp `image`'s signed CDN URL expires at, if it's a signed URL
  // (Instagram/fbcdn `oe`, CloudFront/S3 `Expires`) — parsed once at save/
  // refresh time by utils/imageExpiry.ts and stored here so a stale row
  // doesn't need its URL re-parsed just to know it's stale. Synced like any
  // other field, so a refresh on one device updates every other device's
  // copy without them re-fetching. Absent for a plain, unsigned image URL.
  imageExpiresAt?: string;
  favicon?: string;
  createdAt: string;
  lastCheckedAt?: string;
  pinned?: boolean;
  state?: 'unread' | 'archived';
  tags?: string[];
  author?: string;
  ignored?: boolean;
  collectionId?: string;
  resurfaceEnabled?: boolean;
  resurfaceIntervalIdx?: number;
  lastSurfacedAt?: string;
  nextResurfaceAt?: string;
  reminderChoice?: 'tomorrow' | '1week' | '1month';
  readAt?: string;
  skipResurface?: boolean;
  notificationId?: string;
  // Sync metadata (cross-device). updatedAt is set on every local mutation and
  // reconciled to the server value after sync; deletedAt is a soft-delete tombstone.
  updatedAt?: string;
  deletedAt?: string;
}

export interface Collection {
  id: string;
  name: string;
  color?: string;
  sortOrder?: number;
  createdAt: string;
  // Sync metadata (cross-device); see Link above.
  updatedAt?: string;
  deletedAt?: string;
}

export interface SearchFilters {
  query?: string;
  tag?: string;
  collectionId?: string | null;
  domain?: string;
}
