import { PLATFORMS } from './platformRegistry';
import { matchesDomain, getDomain } from './urlUtils';
import { log } from './logger';

export function getPlatform(url: string): { name: string } | null {
    try {
        const hostname = getDomain(url);
        if (!hostname) return null;
        const match = PLATFORMS.find(p => matchesDomain(url, p.domains));
        const result = match ? { name: match.name } : null;
        log('[getPlatform] returned:', JSON.stringify(result), 'for hostname:', hostname);
        return result;
    } catch {
        log('[getPlatform] returned: null (invalid URL)');
        return null;
    }
}
