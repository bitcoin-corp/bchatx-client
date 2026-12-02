import type { FeedPost } from './post';
import { bmoviesItemAllowed } from './bmovies-screen';

export const BMOVIES_ORIGIN = 'https://www.bmovies.app';
export const BMOVIES_PREFIX = 'bmovies:';
const FETCH_TIMEOUT_MS = 3_000;
const REVALIDATE_S = 60;
const BLURB_MAX = 200;

export type BmoviesItem = {
    id?: unknown; offerId?: unknown; title?: unknown; blurb?: unknown; art?: unknown;
    trailerUrl?: unknown; handle?: unknown; tweetUrl?: unknown; createdAt?: unknown;
    creatorName?: unknown;
};

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export { isExternalPost, mergeExternal, encodeMergedCursor, parseMergedCursor } from './external-core';

export function bmoviesClipUrl(txid: string): string | null {
    if (!txid.startsWith(BMOVIES_PREFIX)) return null;
    const id = txid.slice(BMOVIES_PREFIX.length);
    return id ? `${BMOVIES_ORIGIN}/feed?focus=${encodeURIComponent(id)}` : null;
}

function absUrl(v: unknown): string | null {
    const s = str(v);
    if (!s) return null;
    if (/^https:\/\//i.test(s)) return s;
    if (s.startsWith('/') && !s.startsWith('//')) return `${BMOVIES_ORIGIN}${s}`;
    return null;
}

export function playableClipUrl(v: unknown): string | null {
    const url = absUrl(v);
    if (!url) return null;
    let u: URL;
    try { u = new URL(url); } catch { return null; }
    if (u.origin === BMOVIES_ORIGIN && u.pathname === '/api/tweet-video') {
        const inner = u.searchParams.get('u') ?? '';
        try {
            const t = new URL(inner);
            return t.protocol === 'https:' && t.hostname === 'video.twimg.com' && /\.mp4$/i.test(t.pathname) ? url : null;
        } catch { return null; }
    }
    return /\.mp4$/i.test(u.pathname) ? url : null;
}

export function xHandle(v: unknown): string | null {
    const h = str(v).replace(/^@/, '');
    return /^[A-Za-z0-9_]{1,15}$/.test(h) ? h : null;
}

export function xStatusUrl(v: unknown, handle: string): string | null {
    const m = /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})(?:[/?#]|$)/i.exec(str(v));
    return m && m[1].toLowerCase() === handle.toLowerCase() ? `https://x.com/${m[1]}/status/${m[2]}` : null;
}

export function creditFor(item: BmoviesItem, brand: FeedPost['author']): Pick<FeedPost, 'author' | 'credit'> {
    const handle = xHandle(item.handle);
    const originalUrl = handle ? xStatusUrl(item.tweetUrl, handle) : null;
    if (!handle || !originalUrl) return { author: brand };
    const name = str(item.creatorName).slice(0, 50) || handle;
    return {
        author: {
            address: '', bapId: null, name, handle: null,
            avatar: `https://unavatar.io/x/${handle}?fallback=false`,
        },
        credit: { via: brand.name, profileUrl: `https://x.com/${handle}`, originalUrl },
    };
}

export function bmoviesItemToPost(item: BmoviesItem, author: FeedPost['author']): FeedPost | null {
    if (!bmoviesItemAllowed(item)) return null;
    const id = str(item.offerId) || str(item.id);
    const src = playableClipUrl(item.trailerUrl);
    const at = Date.parse(str(item.createdAt));
    if (!id || !src || !Number.isFinite(at)) return null;
    const title = str(item.title) || 'A clip on bMovies';
    const blurb = str(item.blurb);
    const text = blurb ? `${title}\n\n${blurb.length > BLURB_MAX ? `${blurb.slice(0, BLURB_MAX - 1)}…` : blurb}` : title;
    const poster = absUrl(item.art);
    return {
        txid: `${BMOVIES_PREFIX}${id}`,
        text,
        images: [],
        media: [{ kind: 'video', src, mime: 'video/mp4', thumb: poster, poster, ref: null }],
        links: [],
        app: 'bmovies.app',
        source: 'bmovies',
        external: 'bmovies',
        threadId: null,
        replyTo: null,
        ...creditFor(item, author),
        at,
        likes: 0,
        replies: 0,
    };
}

export function bmoviesPosts(json: unknown, author: FeedPost['author']): FeedPost[] {
    const items = json && typeof json === 'object' && Array.isArray((json as { items?: unknown }).items)
        ? (json as { items: unknown[] }).items : [];
    const seen = new Set<string>();
    const out: FeedPost[] = [];
    for (const it of items) {
        const p = it && typeof it === 'object' ? bmoviesItemToPost(it as BmoviesItem, author) : null;
        if (p && !seen.has(p.txid)) { seen.add(p.txid); out.push(p); }
    }
    return out.sort((a, b) => b.at - a.at);
}

export function tweetIdOf(itemId: string): string | null {
    return /^(?:tweet|convert)-(\d{10,20})(?:-|$)/.exec(itemId)?.[1] ?? null;
}

export function posterFromSyndication(json: unknown, videoSrc: string): string | null {
    const j = json && typeof json === 'object' ? json as Record<string, unknown> : null;
    const quoted = j?.quoted_tweet && typeof j.quoted_tweet === 'object' ? j.quoted_tweet as Record<string, unknown> : null;
    const list = [j?.mediaDetails, quoted?.mediaDetails].flatMap((m) => (Array.isArray(m) ? m : []));
    const urls = list.map((m) => str((m as { media_url_https?: unknown })?.media_url_https))
        .filter((u) => /^https:\/\/pbs\.twimg\.com\//.test(u));
    let mediaId = '';
    try { mediaId = /\/(\d{10,20})\//.exec(new URL(videoSrc).searchParams.get('u') ?? videoSrc)?.[1] ?? ''; } catch {  }
    return urls.find((u) => mediaId && u.includes(`/${mediaId}/`)) ?? urls[0] ?? null;
}

const POSTER_REVALIDATE_S = 86_400;

async function addMissingPosters(posts: FeedPost[]): Promise<FeedPost[]> {
    return Promise.all(posts.map(async (p) => {
        const m = p.media[0];
        const tid = tweetIdOf(p.txid.slice(BMOVIES_PREFIX.length));
        if (!m || m.poster || !tid) return p;
        try {
            const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${tid}&token=x`, {
                signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), next: { revalidate: POSTER_REVALIDATE_S },
            });
            const poster = res.ok ? posterFromSyndication(await res.json(), m.src) : null;
            return poster ? { ...p, media: [{ ...m, poster, thumb: poster }, ...p.media.slice(1)] } : p;
        } catch { return p; }
    }));
}

export async function fetchBmoviesFeed(author: FeedPost['author']): Promise<FeedPost[]> {
    try {
        const res = await fetch(`${BMOVIES_ORIGIN}/api/feed?limit=20`, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: 'application/json' },
            next: { revalidate: REVALIDATE_S },
        });
        return res.ok ? await addMissingPosters(bmoviesPosts(await res.json(), author)) : [];
    } catch { return []; }
}
