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

    if (!res.ok) throw new Error(`DNS query failed: ${res.status}`);

    const data = await res.json() as { Answer?: { data: string }[] };
    const ip = data.Answer?.find(r => r.data)?.data;

    if (!ip) throw new Error(`Could not resolve host: ${hostname}`);
    if (isPrivateIP(ip)) throw new Error(`Blocked: ${hostname} resolves to a private address`);

    return ip;
  } finally {
    clearTimeout(timer);
  }
}
