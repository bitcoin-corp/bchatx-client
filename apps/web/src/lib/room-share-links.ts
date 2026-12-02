export const SHARE_ORIGIN = 'https://www.bchatx.com';

export function canonicalShareOrigin(raw?: string | null): string {
    const s = String(raw || '').trim().replace(/\/+$/, '');
    if (!s) return SHARE_ORIGIN;
    return s.replace(/^https?:\/\/bchatx\.com$/i, SHARE_ORIGIN).replace(/^http:\/\/www\.bchatx\.com$/i, SHARE_ORIGIN);
}

export function roomShareUrl(ref: string, query?: Record<string, string | null | undefined>, origin: string = SHARE_ORIGIN): string {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v) q.set(k, v);
    const qs = q.toString();
    return `${canonicalShareOrigin(origin)}/r/${encodeURIComponent(String(ref || '').replace(/^\$/, ''))}${qs ? `?${qs}` : ''}`;
}

export function inviteShareUrl(code: string, origin: string = SHARE_ORIGIN): string {
    return `${canonicalShareOrigin(origin)}/i/${encodeURIComponent(code)}`;
}
