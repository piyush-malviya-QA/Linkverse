export function getDomain(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function matchesDomain(url: string, domains: string[]): boolean {
  const hostname = getDomain(url);
  if (!hostname) return false;
  return domains.some(d => hostname === d || hostname.endsWith('.' + d));
}
