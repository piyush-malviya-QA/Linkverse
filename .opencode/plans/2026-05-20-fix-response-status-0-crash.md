# Fix: Response status 0 crash (emergent.sh / LinkedIn)

**Date:** 2026-05-20
**Issue:** App crashes with `RangeError: Failed to construct 'Response': The status provided (0) is outside the range [200, 599].`
**Root cause:** The native `fetch` implementation in Hermes has its own internal reference to the `Response` constructor. When a server returns `status: 0` (network error, DNS failure, or certain server behaviors), the native fetch internally constructs `new Response()` with status 0. Our existing polyfill patches `global.Response` but the native fetch bypasses it.

## Fix

**File:** `utils/polyfills.ts` — Add a `global.fetch` wrapper

After the existing `Response` constructor patch, add a wrapper around `global.fetch` that catches the RangeError and returns `Response.error()` instead of letting it crash the app:

```typescript
if (typeof global.fetch !== 'undefined') {
  const originalFetch = global.fetch;
  global.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    try {
      return await originalFetch(input, init);
    } catch (e) {
      if (e instanceof RangeError && (e as Error).message.includes('status') && (e as Error).message.includes('0')) {
        console.warn('[fetch-polyfill] caught status 0 RangeError for:', typeof input === 'string' ? input : (input as Request)?.url ?? 'unknown', '— returning safe error response');
        return Response.error();
      }
      throw e;
    }
  };
}
```

## Why this works

1. The existing `global.Response` patch handles cases where JS code directly constructs `new Response({ status: 0 })`
2. The new `global.fetch` wrapper catches the case where the **native fetch** internally throws the RangeError
3. `Response.error()` returns a Response with `status: 0` but it's a valid Response object that won't crash — our `evaluateResponse` in `urlResolver.ts` already handles `status: 0` by returning `{ status: 'unknown', httpStatus: 0, isAuthGated: false }`
4. The existing try/catch in `resolveUrl` will then catch the error response and fall back to the GET attempt, and eventually return `unknown` status

## This is the same fix as commit d636929 but extended

The original commit (d636929) only patched `global.Response`. This was insufficient because native fetch bypasses that patch. The fix adds a second layer of defense at the `fetch` level.

## Files to modify

| File | Change |
|------|--------|
| `utils/polyfills.ts` | Add `global.fetch` wrapper after existing `Response` patch |

## Testing

After the fix, the Emergent URL should:
1. `cleanUrl()` strips 12 tracking params → `https://app.emergent.sh/landing/`
2. `resolveUrl()` attempts HEAD fetch
3. If status 0 is returned → caught by fetch wrapper → returns `Response.error()`
4. `evaluateResponse` sees status 0 → returns `{ status: 'unknown', httpStatus: 0 }`
5. App continues without crashing, shows "unknown" status for the link
