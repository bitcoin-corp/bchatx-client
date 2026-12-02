import { MAX_POST_CHARS } from '@/lib/feed/script';

export const SHARE_PARAM = 'share';

export function shareText(body: string, ticker: string): string {
    const tail = `\n\n— in $${ticker.toUpperCase()}`;
    const room = Math.max(0, MAX_POST_CHARS - tail.length);
    const text = body.trim();
    const cut = text.length > room ? `${text.slice(0, Math.max(0, room - 1))}…` : text;
    return `${cut}${tail}`;
}

export function feedShareHref(body: string, ticker: string): string {
    return `/feed?${SHARE_PARAM}=${encodeURIComponent(shareText(body, ticker))}`;
}

export function sharedTextFrom(search: string): string {
    const v = new URLSearchParams(search.replace(/^\?/, '')).get(SHARE_PARAM) || '';
    return v.slice(0, MAX_POST_CHARS);
}
