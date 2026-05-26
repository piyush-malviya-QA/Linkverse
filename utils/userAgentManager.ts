import topUserAgents from 'top-user-agents';

/**
 * User Agent Manager for rotating user agents in HTTP requests
 * Uses the top-user-agents package to maintain fresh, realistic user agents
 */
class UserAgentManager {
  private userAgents: string[];
  private currentIndex: number = 0;

  constructor() {
    // Get the latest user agents from the package
    this.userAgents = topUserAgents;
    // Start with a random index to avoid predictable patterns
    this.currentIndex = Math.floor(Math.random() * this.userAgents.length);
  }

  /**
   * Get the next user agent in rotation
   */
  getNext(): string {
    const userAgent = this.userAgents[this.currentIndex];
    this.currentIndex = (this.currentIndex + 1) % this.userAgents.length;
    return userAgent;
  }

  /**
   * Get a random user agent
   */
  getRandom(): string {
    const randomIndex = Math.floor(Math.random() * this.userAgents.length);
    return this.userAgents[randomIndex];
  }

  /**
   * Get the current user agent without advancing the rotation
   */
  getCurrent(): string {
    return this.userAgents[this.currentIndex];
  }

  /**
   * Get all available user agents
   */
  getAll(): string[] {
    return [...this.userAgents];
  }

  /**
   * Get the total count of available user agents
   */
  getCount(): number {
    return this.userAgents.length;
  }

  /**
   * Reset the rotation to a random starting point
   */
  reset(): void {
    this.currentIndex = Math.floor(Math.random() * this.userAgents.length);
  }
}

// Create a singleton instance for the app
export const userAgentManager = new UserAgentManager();

// Export the class for testing or custom instances
export { UserAgentManager };

// Helper function to get headers with rotating user agent
export const getHeadersWithUserAgent = (additionalHeaders: Record<string, string> = {}): Record<string, string> => {
  return {
    'User-Agent': userAgentManager.getNext(),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'DNT': '1',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-User': '?1',
    ...additionalHeaders,
  };
};

// ── Browser-coherent profile detection ──────────────────────────────────────
// Used to keep the (UA, JA3) pair consistent. Sending a Safari UA over a
// Chrome-Android TLS handshake is itself a bot tell, so navigation headers
// are derived from the UA we actually emit.

export type BrowserFamily = 'chrome' | 'edge' | 'firefox' | 'safari' | 'other';
export type ProfilePlatform = '"Windows"' | '"macOS"' | '"Linux"' | '"Android"' | '"iOS"';

export interface UAProfile {
  browser: BrowserFamily;
  version: string;       // major version, e.g. "120"
  platform: ProfilePlatform;
  mobile: boolean;
}

export function parseUAProfile(ua: string): UAProfile {
  // Edge advertises Chrome too, so check Edge first.
  let browser: BrowserFamily = 'other';
  let version = '';

  const edge = ua.match(/Edg(?:e|A|iOS)?\/(\d+)/);
  const chrome = ua.match(/Chrome\/(\d+)/);
  const firefox = ua.match(/Firefox\/(\d+)/);
  const safariVer = ua.match(/Version\/(\d+)[.\d]*\s+Safari/);

  if (edge) {
    browser = 'edge';
    version = edge[1];
  } else if (chrome) {
    browser = 'chrome';
    version = chrome[1];
  } else if (firefox) {
    browser = 'firefox';
    version = firefox[1];
  } else if (safariVer) {
    browser = 'safari';
    version = safariVer[1];
  }

  let platform: ProfilePlatform = '"Windows"';
  let mobile = false;

  if (/Android/.test(ua)) {
    platform = '"Android"';
    mobile = true;
  } else if (/iPhone|iPad|iPod/.test(ua)) {
    platform = '"iOS"';
    mobile = true;
  } else if (/Mac OS X|Macintosh/.test(ua)) {
    platform = '"macOS"';
  } else if (/Linux/.test(ua)) {
    platform = '"Linux"';
  } else if (/Windows NT/.test(ua)) {
    platform = '"Windows"';
  }

  return { browser, version, platform, mobile };
}

function buildSecChUa(profile: UAProfile): string {
  if (profile.browser === 'chrome') {
    return `"Not_A Brand";v="8", "Chromium";v="${profile.version}", "Google Chrome";v="${profile.version}"`;
  }
  if (profile.browser === 'edge') {
    return `"Not_A Brand";v="8", "Chromium";v="${profile.version}", "Microsoft Edge";v="${profile.version}"`;
  }
  return '';
}

function pickByPredicate(predicate: (ua: string) => boolean): string {
  const pool = userAgentManager.getAll().filter(predicate);
  if (pool.length === 0) {
    // Fall back to rotation if filter empties (e.g. top-user-agents drift).
    return userAgentManager.getNext();
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Pick a Chrome-on-Android UA. Pair with Cronet (Chrome) TLS fingerprint. */
export function getNextChromeAndroid(): string {
  return pickByPredicate(ua => /Chrome\/\d+/.test(ua) && /Android/.test(ua) && !/Edg/.test(ua));
}

/** Pick a Safari-on-iOS UA. Pair with curl-impersonate Safari profile. */
export function getNextSafariIOS(): string {
  return pickByPredicate(ua =>
    /Safari\//.test(ua) && /(iPhone|iPad|iPod)/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua),
  );
}

/**
 * Headers a real browser sends on a top-level document navigation. Includes
 * Sec-Fetch-* and (for Chromium UAs) sec-ch-ua client hints. The `ua` arg
 * must match the TLS fingerprint of the underlying transport.
 */
export function getNavigationHeaders(
  ua: string,
  additionalHeaders: Record<string, string> = {},
): Record<string, string> {
  const profile = parseUAProfile(ua);

  const headers: Record<string, string> = {
    'User-Agent': ua,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'max-age=0',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'cross-site',
    'Sec-Fetch-User': '?1',
    'Referer': 'https://www.google.com/',
  };

  if (profile.browser === 'chrome' || profile.browser === 'edge') {
    const secChUa = buildSecChUa(profile);
    if (secChUa) {
      headers['sec-ch-ua'] = secChUa;
      headers['sec-ch-ua-mobile'] = profile.mobile ? '?1' : '?0';
      headers['sec-ch-ua-platform'] = profile.platform;
    }
  }

  return { ...headers, ...additionalHeaders };
}