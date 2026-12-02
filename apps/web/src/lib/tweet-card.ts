import type { LinkPreview } from '@/lib/link-preview';

export const TWEET_SITE = 'X · post';

const STATUS_RE = /^\/(?:([A-Za-z0-9_]{1,15})|i(?:\/web)?)\/status(?:es)?\/(\d{5,25})(?:\/|$)/;

export function parseTweetUrl(raw: string): { user: string | null; id: string } | null {
    let u: URL;
    try { u = new URL(raw); } catch { return null; }
    if (!/^(?:www\.|mobile\.)?(?:x|twitter)\.com$/i.test(u.hostname)) return null;
    const m = STATUS_RE.exec(u.pathname);
    if (!m) return null;
    return { user: m[1] ?? null, id: m[2] };
}

export const fxTwitterApiUrl = (t: { user: string | null; id: string }) =>
    `https://api.fxtwitter.com/${t.user ?? 'i'}/status/${t.id}`;

interface FxTweet {
    text?: string;
    author?: { name?: string; screen_name?: string; avatar_url?: string };
    media?: { photos?: { url?: string }[]; videos?: { thumbnail_url?: string }[]; mosaic?: { formats?: { jpeg?: string } } } | null;
}

const https = (s: unknown): string | null => (typeof s === 'string' && /^https:\/\//i.test(s) ? s : null);

export function previewFromFxTweet(url: string, body: unknown): LinkPreview | null {
    const t = (body as { tweet?: FxTweet } | null)?.tweet;
    if (!t || !t.author?.screen_name) return null;
    const handle = t.author.screen_name;
    const id = parseTweetUrl(url)?.id;
    const text = (t.text ?? '').replace(/\s+\n/g, '\n').trim();
    const media = https(t.media?.photos?.[0]?.url) ?? https(t.media?.videos?.[0]?.thumbnail_url) ?? https(t.media?.mosaic?.formats?.jpeg);
    return {
        url,
        final_url: id ? `https://x.com/${handle}/status/${id}` : url,
        site_name: TWEET_SITE,
        title: (t.author.name || handle).slice(0, 160),
        description: text.length > 300 ? `${text.slice(0, 299)}…` : text || null,
        image_url: media,
        favicon_url: https(t.author.avatar_url)?.replace(/_normal(\.\w+)$/, '_200x200$1') ?? null,
        ok: true,
    };
}

export function tweetFields(p: LinkPreview): { name: string; handle: string; avatar: string | null; text: string; media: string | null; href: string } | null {
    if (p.site_name !== TWEET_SITE) return null;
    const t = parseTweetUrl(p.final_url || p.url);
    if (!t?.user) return null;
    return { name: p.title || t.user, handle: t.user, avatar: p.favicon_url, text: p.description || '', media: p.image_url, href: p.final_url || p.url };
}

export const isSquareish = (w: number, h: number) => w > 0 && h > 0 && Math.max(w, h) / Math.min(w, h) < 1.2;
