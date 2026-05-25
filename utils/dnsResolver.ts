import ipaddr from 'ipaddr.js';
import { TTLCache } from './cache';

const dnsCache = new TTLCache<string>(24 * 60 * 60 * 1000, 1000); // 24h TTL

function isPrivateIP(ip: string): boolean {
  try {
    const addr = ipaddr.process(ip); // handles IPv4-mapped IPv6 too
    const range = addr.range();
    return range === 'private'
      || range === 'loopback'
      || range === 'linkLocal'
      || range === 'uniqueLocal'
      || range === 'unspecified';
  } catch {
    return false;
  }
}

export async function resolveDNSHost(url: string): Promise<string> {
  const { hostname } = new URL(url);

  const cached = dnsCache.get(hostname);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`,
      { headers: { Accept: 'application/dns-json' }, signal: controller.signal }
    );

    if (!res.ok) return hostname;

    const data = await res.json() as { Answer?: { data: string }[] };
    const ip = data.Answer?.find(r => r.data)?.data;

    if (!ip) return hostname;
    if (isPrivateIP(ip)) throw new Error('URL resolves to a private address');

    dnsCache.set(hostname, ip);
    return ip;
  } catch (e) {
    if ((e as Error).message === 'URL resolves to a private address') throw e;
    return hostname;
  } finally {
    clearTimeout(timer);
  }
}
