import ipaddr from 'ipaddr.js';

type UnsafeReason = 'private_ip' | 'bad_scheme' | 'loopback' | 'link_local' | 'unspecified';

export type UrlSafetyResult =
  | { ok: true }
  | { ok: false; reason: UnsafeReason };

export class UnsafeUrlError extends Error {
  readonly reason: UnsafeReason;

  constructor(reason: UnsafeReason, url?: string) {
    const hints: Record<UnsafeReason, string> = {
      private_ip: 'URL points to a private network',
      bad_scheme: 'URL uses a disallowed scheme',
      loopback: 'URL points to a loopback address',
      link_local: 'URL points to a link-local address',
      unspecified: 'URL points to an unspecified address',
    };
    super(url ? `${hints[reason]}: ${url}` : hints[reason]);
    this.name = 'UnsafeUrlError';
    this.reason = reason;
  }
}

const IPV4_BANS: { cidr: string; reason: UnsafeReason }[] = [
  { cidr: '0.0.0.0/8', reason: 'unspecified' },
  { cidr: '127.0.0.0/8', reason: 'loopback' },
  { cidr: '10.0.0.0/8', reason: 'private_ip' },
  { cidr: '172.16.0.0/12', reason: 'private_ip' },
  { cidr: '192.168.0.0/16', reason: 'private_ip' },
  { cidr: '169.254.0.0/16', reason: 'link_local' },
  { cidr: '100.64.0.0/10', reason: 'private_ip' },
];

const IPV6_BANS: { cidr: string; reason: UnsafeReason }[] = [
  { cidr: '::/128', reason: 'unspecified' },
  { cidr: '::1/128', reason: 'loopback' },
  { cidr: 'fc00::/7', reason: 'private_ip' },
  { cidr: 'fe80::/10', reason: 'link_local' },
];

const IPV4_BAN_RANGES: { range: [ipaddr.IPv4, number]; reason: UnsafeReason }[] = IPV4_BANS.map(b => ({
  range: ipaddr.parseCIDR(b.cidr) as [ipaddr.IPv4, number],
  reason: b.reason,
}));

const IPV6_BAN_RANGES: { range: [ipaddr.IPv6, number]; reason: UnsafeReason }[] = IPV6_BANS.map(b => ({
  range: ipaddr.parseCIDR(b.cidr) as [ipaddr.IPv6, number],
  reason: b.reason,
}));

export function assertSafeUrl(rawUrl: string): UrlSafetyResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'bad_scheme' };
  }
  return checkUrl(parsed);
}

export function isSafeRedirect(from: URL, to: URL): UrlSafetyResult {
  void from;
  if (to.protocol.toLowerCase() !== 'https:') {
    return { ok: false, reason: 'bad_scheme' };
  }
  return checkUrl(to);
}

// True for plain http:// (any host) and for localhost/private/link-local/
// loopback/unspecified hosts — the set of links we allow to be saved but
// skip the metadata-preview fetch for. False for other disallowed schemes,
// which stay fully blocked upstream.
export function shouldSkipPreview(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol.toLowerCase() === 'http:') return true;
  const safety = assertSafeUrl(rawUrl);
  return !safety.ok && safety.reason !== 'bad_scheme';
}

// Scheme-only sanity check: is this a well-formed http(s) URL at all.
export function isWebUrl(rawUrl: string): boolean {
  try {
    const p = new URL(rawUrl);
    return p.protocol === 'http:' || p.protocol === 'https:';
  } catch {
    return false;
  }
}

function checkUrl(parsed: URL): UrlSafetyResult {
  const scheme = parsed.protocol.toLowerCase();
  let host = parsed.hostname.toLowerCase();
  // WHATWG URL wraps IPv6 literals in brackets (e.g. "[::1]"); strip them so
  // ipaddr.js can parse the address.
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }

  if (scheme !== 'https:' && scheme !== 'http:') {
    return { ok: false, reason: 'bad_scheme' };
  }

  if (host === 'localhost' || host.endsWith('.localhost')) {
    return { ok: false, reason: 'loopback' };
  }

  if (ipaddr.isValid(host)) {
    return checkIpLiteral(host);
  }

  return { ok: true };
}

function checkIpLiteral(host: string): UrlSafetyResult {
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    addr = ipaddr.process(host);
  } catch {
    return { ok: true };
  }

  if (addr instanceof ipaddr.IPv4) {
    for (const ban of IPV4_BAN_RANGES) {
      if (addr.match(ban.range[0], ban.range[1])) {
        return { ok: false, reason: ban.reason };
      }
    }
  } else if (addr instanceof ipaddr.IPv6) {
    for (const ban of IPV6_BAN_RANGES) {
      if (addr.match(ban.range[0], ban.range[1])) {
        return { ok: false, reason: ban.reason };
      }
    }
  }

  return { ok: true };
}
