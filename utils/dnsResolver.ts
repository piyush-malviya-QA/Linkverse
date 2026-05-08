const PRIVATE_IP_RE = /^(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|0\.0\.0\.0|::1$|fc00:|fd)/;

function isPrivateIP(ip: string): boolean {
  return PRIVATE_IP_RE.test(ip);
}

export async function resolveDNSHost(url: string): Promise<string> {
  const { hostname } = new URL(url);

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

    return ip;
  } catch (e) {
    if ((e as Error).message === 'URL resolves to a private address') throw e;
    return hostname;
  } finally {
    clearTimeout(timer);
  }
}
