import { isBchatxHost } from '@/lib/app-hosts';

export const PROFILE_PREFIX = '/u';
export const PROFILE_PAGE_PREFIX = '/profile';
export const BCHATX_ORIGIN = 'https://www.bchatx.com';

const bare = (h: string) => (h || '').trim().replace(/^[@$]/, '').toLowerCase();

export function profileHref(handle: string): string {
    return `${PROFILE_PREFIX}/${encodeURIComponent(bare(handle))}`;
}

export function profileUrl(handle: string): string {
    return `${BCHATX_ORIGIN}${profileHref(handle)}`;
}

const keep = (search: string) => (search && search !== '?' ? search : '');

export function bchatxProfileRoute(
    host: string | null | undefined, pathname: string, search: string,
): { kind: 'rewrite' | 'redirect'; to: string } | null {
    if (!isBchatxHost(host)) return null;
    const p = pathname || '/';
    const u = /^\/u\/([^/]+)\/?$/.exec(p);
    if (u) {
        if (u[1] !== u[1].toLowerCase()) return { kind: 'redirect', to: `${PROFILE_PREFIX}/${u[1].toLowerCase()}${keep(search)}` };
        return { kind: 'rewrite', to: `${PROFILE_PAGE_PREFIX}/${u[1]}` };
    }
    const prof = /^\/profile\/([^/]+)(?:\/.*)?$/.exec(p);
    if (prof) return { kind: 'redirect', to: `${PROFILE_PREFIX}/${prof[1]}${keep(search)}` };
    return null;
}

