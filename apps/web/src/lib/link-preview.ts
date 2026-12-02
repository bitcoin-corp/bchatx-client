export const URL_RE = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}])/gi;

export function extractUrls(text: string | null | undefined): string[] {
    if (!text) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const m of text.matchAll(URL_RE)) {
        const u = m[1];
        if (!seen.has(u)) { seen.add(u); out.push(u); }
    }
    return out;
}

export interface LinkPreview {
    url: string;
    final_url: string | null;
    site_name: string | null;
    title: string | null;
    description: string | null;
    image_url: string | null;
    favicon_url: string | null;
    ok: boolean;
}

const TRACKING_PARAMS = /^(utm_|fbclid$|gclid$|mc_[ce]id$|igshid$|si$|ref_src$|ref_url$)/i;

const SHARE_TOKEN_HOSTS = /(^|\.)(twitter\.com|x\.com|t\.co)$/i;
const SHARE_TOKENS = /^[st]$/i;

export function normaliseUrl(raw: string): string | null {
    let u: URL;
    try { u = new URL(raw.trim()); } catch { return null; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    const shareHost = SHARE_TOKEN_HOSTS.test(u.hostname);
    for (const k of [...u.searchParams.keys()]) {
        if (TRACKING_PARAMS.test(k) || (shareHost && SHARE_TOKENS.test(k))) u.searchParams.delete(k);
    }
    return u.toString();
}
