import type { FeedPost } from './post';
import { postHref, sourceUrl } from './post';
import { externalLabel } from './external-urls';
import type { FeedMedia } from './media';

export const REEL_PARAM = 'watch';

export type ReelClip = {
    id: string;
    post: FeedPost;
    video: FeedMedia;
    poster: string | null;
    title: string;
    body: string;
    creator: { name: string; handle: string | null; avatar: string | null; href: string | null };
    via: string | null;
    originalUrl: string | null;
    site: { label: string; url: string } | null;
    onChain: boolean;
};

type Credit = { via?: unknown; profileUrl?: unknown; originalUrl?: unknown };
const httpsUrl = (v: unknown): string | null => (typeof v === 'string' && /^https:\/\//i.test(v) ? v : null);

export const stripTco = (text: string): string =>
    text.replace(/\s*https?:\/\/t\.co\/[A-Za-z0-9]+/g, '').replace(/[ \t]+\n/g, '\n').trim();

export const firstVideo = (p: FeedPost): FeedMedia | null => p.media?.find((m) => m.kind === 'video' && !!m.src) ?? null;
export const isReelPost = (p: FeedPost): boolean => !!firstVideo(p);

export function reelClipOf(p: FeedPost): ReelClip | null {
    const video = firstVideo(p);
    if (!video) return null;
    const credit = ((p as FeedPost & { credit?: Credit }).credit ?? {}) as Credit;
    const lines = (p.external ? stripTco(p.text || '') : p.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const title = lines[0] ?? '';
    const body = lines.slice(1).filter((l) => l !== title).join('\n');
    const handle = p.author.handle ?? null;
    const creatorHref = httpsUrl(credit.profileUrl) ?? (handle ? `/u/${encodeURIComponent(handle)}` : null);
    const siteUrl = p.external ? sourceUrl(p) : null;
    return {
        id: p.txid,
        post: p,
        video,
        poster: video.poster ?? video.thumb ?? null,
        title,
        body,
        creator: {
            name: p.author.name || handle || 'Unknown',
            handle: handle ?? (httpsUrl(credit.profileUrl)?.match(/x\.com\/([A-Za-z0-9_]{1,15})/i)?.[1] ?? null),
            avatar: p.author.avatar ?? null,
            href: creatorHref,
        },
        via: typeof credit.via === 'string' && credit.via ? credit.via : null,
        originalUrl: httpsUrl(credit.originalUrl),
        site: p.external && siteUrl ? { label: externalLabel(p.external), url: siteUrl } : null,
        onChain: !p.external,
    };
}

export function reelClips(posts: FeedPost[]): ReelClip[] {
    const seen = new Set<string>();
    const out: ReelClip[] = [];
    for (const p of posts) {
        if (seen.has(p.txid)) continue;
        const c = reelClipOf(p);
        if (c) { seen.add(p.txid); out.push(c); }
    }
    return out;
}

export function preloadFor(index: number, active: number): 'auto' | 'metadata' | null {
    if (index === active) return 'auto';
    if (index === active + 1) return 'metadata';
    return null;
}

export function reelShareUrl(origin: string, handle: string, id: string): string {
    const q = new URLSearchParams({ tab: 'media', [REEL_PARAM]: id });
    return `${origin}/u/${encodeURIComponent(handle.replace(/^[@$]/, '').toLowerCase())}?${q}`;
}

export const reelPostHref = (c: ReelClip): string => postHref(c.post);

export function reelStep(key: string): -1 | 0 | 1 {
    if (key === 'ArrowDown' || key === 'j' || key === 'PageDown') return 1;
    if (key === 'ArrowUp' || key === 'k' || key === 'PageUp') return -1;
    return 0;
}
