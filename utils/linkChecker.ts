import { getHeadersWithUserAgent } from './userAgentManager';

export async function checkLinkStatus(url: string): Promise<{
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
}> {
    const doFetch = async (method: 'HEAD' | 'GET'): Promise<Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
            const response = await fetch(url, {
                method,
                redirect: 'follow',
                signal: controller.signal,
                headers: getHeadersWithUserAgent(),
            });
            console.log('[checkLinkStatus]', method, 'response status:', response.status, 'ok:', response.ok);
            return response;
        } finally {
            clearTimeout(timer);
        }
    };

    const evaluateResponse = (response: Response): {
        status: 'ok' | 'dead' | 'unknown';
        httpStatus: number;
        isAuthGated: boolean;
    } => {
        const code = response.status;
        if (code === 401 || code === 403 || code === 429) {
            return { status: 'unknown', httpStatus: code, isAuthGated: true };
        }
        if (code === 404 || code === 410 || code >= 500) {
            return { status: 'dead', httpStatus: code, isAuthGated: false };
        }
        if (code >= 200 && code < 400) {
            return { status: 'ok', httpStatus: code, isAuthGated: false };
        }
        return { status: 'unknown', httpStatus: code, isAuthGated: false };
    };

    try {
        let response = await doFetch('HEAD');
        const headCode = response.status;
        // If HEAD fails with anything other than auth errors, try GET
        // (many sites / shorteners don't support HEAD)
        if (headCode !== 401 && headCode !== 403 && headCode !== 429 && !response.ok) {
            response = await doFetch('GET');
        }
        const result = evaluateResponse(response);
        console.log('[checkLinkStatus] returned:', JSON.stringify(result));
        return result;
    } catch {
        // HEAD threw (timeout / network error) — try GET fallback
        console.warn('[checkLinkStatus] HEAD failed, trying GET fallback');
        try {
            const response = await doFetch('GET');
            const result = evaluateResponse(response);
            console.log('[checkLinkStatus] returned (GET fallback):', JSON.stringify(result));
            return result;
        } catch (e) {
            const isAbortError = e instanceof Error && e.name === 'AbortError';
            if (isAbortError) {
                console.warn('[checkLinkStatus] GET request timed out');
            } else {
                console.error('[checkLinkStatus] GET also failed:', e);
            }
            const result = { status: 'unknown' as const, httpStatus: 0, isAuthGated: false };
            console.log('[checkLinkStatus] returned:', JSON.stringify(result));
            return result;
        }
    }
}
