import type { FeedPost } from './post';
import type { FeedMedia } from './media';
import { matchesNsfw } from './nsfw';

export const B3D_PREFIX = 'b3d:';
export const GP = 'https://ordinals.gorillapool.io';
export const ORDFS_CONTENT = 'https://ordfs.network/content/';
export const MARKET = 'https://1sat.market';
const FETCH_TIMEOUT_MS = 6_000;
const FRESH_MS = 5 * 60_000;
const COLD_WAIT_MS = 2_500;
const PER_CARD = 3;
const PER_COLLECTION_FETCH = 100;

export const B3D_COLLECTIONS: readonly { id: string; name: string; by: string }[] = [
    { id: '897a8d56745d331518d8d88541734a55bdef58409bd99425ce4b4930397d2f11_0', name: '3D Ordi Collection', by: '3DOrdi' },
    { id: '2c8437c8cfe0a0737647c401cab743078332a19f9190fdd29551bf5a2464b3c0_0', name: 'TREECHAT GENESIS RING', by: '3DOrdi' },
    { id: '22a20866f6702aa9a78013af92b47278ce4be7adff9206a827041510af3b11dc_0', name: 'BITCOIN BSV GENESIS RING', by: '3DOrdi' },
    { id: '05d69bed9a10b8547b32e1afb63d8cf2759a2619039398a483093d1d8663fd6c_0', name: 'Cucumber 3D | Limited', by: '3DOrdi' },
    { id: 'eb01b5e6f3a61b36abec965754b267af8554aec44863c1048636f344df4fbd09_0', name: 'ONE EXTRAORDINARY CUCUMBER', by: '3DOrdi' },
    { id: '1933f6aee9785da861670a17a9b083224d4ff10efaaafb06a6e6b3c6262292d7_0', name: 'Brawlies', by: '3DOrdi' },
    { id: '016b4d4bab7817d33a91c6d35eaf86db111c886b228417329dbbb4875694d4c0_0', name: 'Los 50 cientificos', by: '3DOrdi' },
    { id: '5337bdd7baf37ff1573b2937e51f5f5070ba4b245e4f90768cf355d2497c652e_0', name: 'n.23 Major HTML Colours (3D)', by: 'Zoide' },
    { id: '018907d5a8765640befe2215be3d70badae9da3c258add8732e460e30a876126_0', name: 'Based Froglets 3D', by: 'ZoideNFT' },
    { id: '4b0157045449ae0e695f49bb99a6e28ccced1ae44547ee7971b25cf43c07698b_0', name: 'NPC-3000 Loading Programs', by: '1Sat' },
    { id: '16bc2d68f612dd5a4af50bf079c1c0c6fb6a69fd356d8003ab69a5de9ebdc4c6_0', name: 'Based Frogs | Action Figures', by: 'ZoideNFT' },
];

export const BLOCKED_ORIGINS: ReadonlySet<string> = new Set<string>([]);

const MODEL_RE = /^model\/[a-z0-9.+-]+$/i;
const OUTPOINT_RE = /^[0-9a-f]{64}_\d+$/;

const ANCHOR = { height: 971_103, ms: 1_792_024_059_000 };
export const heightToMs = (h: number): number => ANCHOR.ms - (ANCHOR.height - h) * 600_000;

export type GpRow = {
    outpoint?: unknown; height?: unknown;
    origin?: { outpoint?: unknown; data?: GpData } | null;
    data?: GpData | null;
};
type GpData = {
    map?: { name?: unknown; app?: unknown; subTypeData?: { name?: unknown; collectionId?: unknown } | null } | null;
    insc?: { file?: { type?: unknown } | null } | null;
    list?: { price?: unknown } | null;
};

export type B3dItem = { origin: string; outpoint: string; name: string; collectionId: string | null; app: string; price: number | null; at: number };

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function rowToItem(row: GpRow): B3dItem | null {
    const meta = row.origin?.data ?? row.data ?? null;
    const origin = str(row.origin?.outpoint) || str(row.outpoint);
    const outpoint = str(row.outpoint) || origin;
    if (!OUTPOINT_RE.test(origin) || !MODEL_RE.test(str(meta?.insc?.file?.type))) return null;
    const name = (str(meta?.map?.subTypeData?.name) || str(meta?.map?.name) || '3D model').slice(0, 80);
    const collectionId = str(meta?.map?.subTypeData?.collectionId) || null;
    if (BLOCKED_ORIGINS.has(origin) || (collectionId && BLOCKED_ORIGINS.has(collectionId)) || matchesNsfw(name)) return null;
    const p = Number(row.data?.list?.price);
    const h = Number(row.height);
    return {
        origin, outpoint, name, collectionId, app: str(meta?.map?.app),
        price: Number.isFinite(p) && p > 0 ? p : null,
        at: Number.isFinite(h) && h > 0 ? heightToMs(h) : 0,
    };
}

export const modelUrl = (origin: string): string => `${ORDFS_CONTENT}${origin}`;
const modelMedia = (i: B3dItem): FeedMedia => ({ kind: 'model', src: modelUrl(i.origin), mime: 'model/gltf-binary', thumb: null, ref: i.origin });

export function formatSats(sats: number): string {
    return sats >= 100_000 ? `${+(sats / 1e8).toFixed(8)} BSV` : `${sats.toLocaleString('en-GB')} sats`;
}

function post(id: string, text: string, media: FeedMedia[], at: number, author: FeedPost['author'], app: string): FeedPost {
    return {
        txid: `${B3D_PREFIX}${id}`, text, images: [], media, links: [], app, source: 'b3d', external: 'b3d',
        threadId: null, replyTo: null, author, at, likes: 0, replies: 0,
    };
}

export function b3dPosts(listings: B3dItem[], collections: ReadonlyMap<string, B3dItem[]>, author: FeedPost['author']): FeedPost[] {
    const pinned = new Map(B3D_COLLECTIONS.map((c) => [c.id, c]));
    const out: FeedPost[] = [];
    const listedIn = new Map<string, B3dItem[]>();
    const seen = new Set<string>();
    for (const l of listings) {
        if (seen.has(l.origin)) continue;
        seen.add(l.origin);
        if (l.collectionId && pinned.has(l.collectionId)) {
            listedIn.set(l.collectionId, [...(listedIn.get(l.collectionId) ?? []), l]);
            continue;
        }
        const text = `${l.name}\n\n3D model · for sale at ${formatSats(l.price ?? 0)}`;
        if (l.price != null) out.push(post(l.origin, text, [modelMedia(l)], l.at, author, '1sat.market'));
    }
    for (const c of B3D_COLLECTIONS) {
        if (BLOCKED_ORIGINS.has(c.id)) continue;
        const listed = listedIn.get(c.id) ?? [];
        const items = [...listed, ...(collections.get(c.id) ?? []).filter((i) => !listed.some((l) => l.origin === i.origin))];
        if (!items.length) continue;
        const show = items.slice(0, PER_CARD);
        const prices = listed.map((l) => l.price).filter((p): p is number => p != null);
        const count = items.length >= PER_COLLECTION_FETCH ? `${PER_COLLECTION_FETCH}+` : String(items.length);
        const lines = [
            c.name,
            '',
            `${count} 3D ${items.length === 1 ? 'model' : 'models'} by ${c.by}${prices.length ? ` · ${prices.length} for sale from ${formatSats(Math.min(...prices))}` : ''}`,
            show.map((i) => i.name).join(' · '),
        ];
        out.push(post(c.id, lines.join('\n'), show.map(modelMedia), Math.max(...items.map((i) => i.at)), author, '1sat.market'));
    }
    return out.sort((a, b) => b.at - a.at);
}

export function b3dPostUrl(txid: string): string | null {
    if (!txid.startsWith(B3D_PREFIX)) return null;
    const id = txid.slice(B3D_PREFIX.length);
    if (!OUTPOINT_RE.test(id)) return null;
    return B3D_COLLECTIONS.some((c) => c.id === id) ? `${MARKET}/collection/${id}` : `${MARKET}/outpoint/${id}`;
}

async function gp(path: string, body?: unknown): Promise<GpRow[]> {
    try {
        const res = await fetch(`${GP}${path}`, {
            method: body ? 'POST' : 'GET',
            headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        const j: unknown = res.ok ? await res.json() : [];
        return Array.isArray(j) ? (j as GpRow[]) : [];
    } catch { return []; }
}

const items = (rows: GpRow[]): B3dItem[] => rows.map(rowToItem).filter((i): i is B3dItem => !!i);

async function fetchAll(author: FeedPost['author']): Promise<FeedPost[]> {
    const [listings, ...cols] = await Promise.all([
        gp('/api/market?limit=300&type=model&dir=desc').then(items),
        ...B3D_COLLECTIONS.map((c) => gp(`/api/inscriptions/search?limit=${PER_COLLECTION_FETCH}`, { map: { subTypeData: { collectionId: c.id } } }).then(items)),
    ]);
    return b3dPosts(listings, new Map(B3D_COLLECTIONS.map((c, i) => [c.id, cols[i]])), author);
}

let cache: { at: number; posts: FeedPost[] } | null = null;
let inflight: Promise<FeedPost[]> | null = null;

function refresh(author: FeedPost['author']): Promise<FeedPost[]> {
    inflight ??= fetchAll(author)
        .then((posts) => {
            if (posts.length || !cache) cache = { at: Date.now(), posts };
            return cache.posts;
        })
        .finally(() => { inflight = null; });
    return inflight;
}

export async function fetchB3dFeed(author: FeedPost['author']): Promise<FeedPost[]> {
    const withAuthor = (ps: FeedPost[]) => ps.map((p) => ({ ...p, author }));
    if (cache) {
        if (Date.now() - cache.at > FRESH_MS) void refresh(author).catch(() => {});
        return withAuthor(cache.posts);
    }
    const timeout = new Promise<FeedPost[]>((r) => setTimeout(() => r([]), COLD_WAIT_MS));
    return withAuthor(await Promise.race([refresh(author).catch(() => [] as FeedPost[]), timeout]));
}
