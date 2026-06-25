import { assertSafeUrl, UnsafeUrlError } from './urlSafety';

export async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  init?: RequestInit,
): Promise<Response> {
  if (!assertSafeUrl(url).ok) {
    throw new UnsafeUrlError('private_ip', url);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
