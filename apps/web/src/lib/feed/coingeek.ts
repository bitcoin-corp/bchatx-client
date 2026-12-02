import type { FeedPost } from './post';

export const COINGEEK_PREFIX = 'coingeek:';
export const COINGEEK_ORIGIN = 'https://coingeek.com';
export const COINGEEK_HANDLE = 'coingeek';
const API = `${COINGEEK_ORIGIN}/wp-json/wp/v2/posts`;
const FIELDS = 'id,date_gmt,link,title,excerpt,_links.wp:featuredmedia,_embedded';
const FETCH_TIMEOUT_MS = 5_000;
export const REVALIDATE_S = 600;
const EXCERPT_MAX = 400;
const PAGE_MAX = 20;

export const COINGEEK_AUTHOR: FeedPost['author'] = {
    address: 'coingeek:CoinGeek', bapId: null, name: 'CoinGeek', avatar: '/feed-sources/coingeek.png', handle: COINGEEK_HANDLE,
};

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };

export function plainText(html: string): string {
    return html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#(\d{1,6});/g, (_, n) => { const c = Number(n); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
        .replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => { const c = parseInt(n, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
        .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
        .replace(/\s+/g, ' ')
        .trim();
}

export function coingeekUrl(v: unknown): string | null {
    try {
        const u = new URL(str(v));
        return u.protocol === 'https:' && (u.hostname === 'coingeek.com' || u.hostname.endsWith('.coingeek.com')) ? u.toString() : null;
    } catch { return null; }
}

export function coingeekPostUrl(txid: string): string | null {
    if (!txid.startsWith(COINGEEK_PREFIX)) return null;
    const id = txid.slice(COINGEEK_PREFIX.length);
    return /^\d{1,12}$/.test(id) ? `${COINGEEK_ORIGIN}/?p=${id}` : null;
}

function featuredImage(item: Rec): string | null {
    const media = rec((rec(item._embedded)['wp:featuredmedia'] as unknown[] | undefined)?.[0]);
    const sizes = rec(rec(media.media_details).sizes);
    for (const k of ['medium_large', 'large', 'news-list']) {
        const u = coingeekUrl(rec(sizes[k]).source_url);
        if (u) return u;
    }
    return coingeekUrl(media.source_url);
}

const imageMime = (u: string) => (/\.png$/i.test(u) ? 'image/png' : /\.jpe?g$/i.test(u) ? 'image/jpeg' : /\.gif$/i.test(u) ? 'image/gif' : 'image/webp');

export function coingeekItemToPost(item: unknown, author: FeedPost['author'] = COINGEEK_AUTHOR): FeedPost | null {
    const p = rec(item);
    const id = str(p.id);
    if (!/^\d{1,12}$/.test(id)) return null;
    const title = plainText(str(rec(p.title).rendered)).slice(0, 300);
    const at = Date.parse(`${str(p.date_gmt)}Z`);
    if (!title || !Number.isFinite(at)) return null;
    let excerpt = plainText(str(rec(p.excerpt).rendered)).replace(/\s*The post .+ appeared first on CoinGeek\.?$/i, '');
    if (excerpt.length > EXCERPT_MAX) excerpt = `${excerpt.slice(0, EXCERPT_MAX - 1).trimEnd()}…`;
    const link = coingeekUrl(p.link) ?? coingeekPostUrl(`${COINGEEK_PREFIX}${id}`)!;
    const img = featuredImage(p);
    return {
        txid: `${COINGEEK_PREFIX}${id}`,
        text: excerpt ? `${title}\n\n${excerpt}` : title,
        images: [],
        media: img ? [{ kind: 'image', src: img, mime: imageMime(img), thumb: img, ref: null }] : [],
        links: [{ kind: 'link', url: link, host: 'coingeek.com' }],
        app: 'coingeek',
        source: 'coingeek',
        external: 'coingeek',
        threadId: null,
        replyTo: null,
        author,
        at,
        likes: 0,
        replies: 0,
    };
}

export function parseCoingeekPosts(body: unknown, author: FeedPost['author'] = COINGEEK_AUTHOR): FeedPost[] {
    if (!Array.isArray(body)) return [];
    const seen = new Set<string>();
    const out: FeedPost[] = [];
    for (const it of body) {
        const p = coingeekItemToPost(it, author);
        if (p && !seen.has(p.txid)) { seen.add(p.txid); out.push(p); }
    }
    return out.sort((a, b) => b.at - a.at);
}

const cache = new Map<string, { at: number; posts: FeedPost[] }>();

export async function coingeekPage(page: number, limit = PAGE_MAX): Promise<FeedPost[]> {
    if (!Number.isInteger(page) || page < 1 || page > 50) return [];
    const n = Math.max(1, Math.min(PAGE_MAX, limit));
    const key = `${page}:${n}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < REVALIDATE_S * 1000) return hit.posts;
    try {
        const res = await fetch(`${API}?per_page=${n}&page=${page}&_embed=wp:featuredmedia&_fields=${FIELDS}`, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: 'application/json' },
            next: { revalidate: REVALIDATE_S },
        });
        const posts = res.ok ? parseCoingeekPosts(await res.json()) : [];
        if (res.ok || res.status === 400) cache.set(key, { at: Date.now(), posts });
        return posts;
    } catch { return hit?.posts ?? []; }
}

export async function fetchCoingeekFeed(author: FeedPost['author']): Promise<FeedPost[]> {
    const posts = await coingeekPage(1);
    return posts.map((p) => ({ ...p, author: { ...COINGEEK_AUTHOR, ...author, name: 'CoinGeek', avatar: COINGEEK_AUTHOR.avatar } }));
}
