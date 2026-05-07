export async function checkLinkStatus(url: string): Promise<{
    status: 'ok' | 'dead' | 'unknown';
    httpStatus: number;
    isAuthGated: boolean;
}> {
    const doFetch = async (method: 'HEAD' | 'GET'): Promise<Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
            return await fetch(url, { method, redirect: 'follow', signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }
    };

    try {
        let response = await doFetch('HEAD');
        if (response.status === 405 || response.status === 501) {
            response = await doFetch('GET');
        }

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
    } catch {
        return { status: 'unknown', httpStatus: 0, isAuthGated: false };
    }
}
