import { isTxid, type FeedPost } from './post';
import { isExternalPost } from './external-core';

export const PAGE_SIZE = 20;

export interface TimelineCursor {
    ts: number;
    txid: string;
    bp: number;
    ip: number;
    tw: string | null;
    pk: number;
    fw: number;
    tc: number;
    hl: number;
    rx: number;
    cg: number;
}

export const FIRST_CURSOR: TimelineCursor = { ts: 0, txid: '', bp: 1, ip: 1, tw: '', pk: 1, fw: 1, tc: 1, hl: 1, rx: 1, cg: 1 };

const b64url = (s: string) => Buffer.from(s, 'utf8').toString('base64url');
const unb64url = (s: string) => Buffer.from(s, 'base64url').toString('utf8');

export function encodeCursor(c: TimelineCursor): string {
    return b64url(JSON.stringify([c.ts, c.txid, c.bp, c.ip, c.tw, c.pk, c.fw, c.tc, c.hl, c.rx, c.cg]));
}

const PAGE_MAX = 200;
const okPage = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= PAGE_MAX;

export function decodeCursor(raw: string | null | undefined): TimelineCursor {
    if (!raw || raw.length > 400) return { ...FIRST_CURSOR };
    try {
        const a = JSON.parse(unb64url(raw)) as unknown;
        if (!Array.isArray(a) || a.length < 5 || a.length > 11) return { ...FIRST_CURSOR };
        const [ts, txid, bp, ip, tw] = a;
        const pk = a.length >= 6 ? a[5] : 1;
        const fw = a.length >= 7 ? a[6] : 1;
        const tc = a.length >= 8 ? a[7] : 1;
        const hl = a.length >= 9 ? a[8] : 1;
        const rx = a.length >= 10 ? a[9] : 1;
        const cg = a.length >= 11 ? a[10] : 1;
        if (typeof ts !== 'number' || !Number.isFinite(ts) || ts < 0) return { ...FIRST_CURSOR };
        if (typeof txid !== 'string' || (txid && !isTxid(txid))) return { ...FIRST_CURSOR };
        if (!okPage(bp) || !okPage(ip) || !okPage(pk) || !okPage(fw) || !okPage(tc) || !okPage(hl) || !okPage(rx) || !okPage(cg)) return { ...FIRST_CURSOR };
        if (tw !== null && (typeof tw !== 'string' || !/^[0-9a-f]{0,64}$/i.test(tw))) return { ...FIRST_CURSOR };
        return { ts, txid: txid.toLowerCase(), bp, ip, tw, pk, fw, tc, hl, rx, cg };
    } catch {
        return { ...FIRST_CURSOR };
    }
}

export function indexerIsLive(health: unknown): boolean {
    const h = health && typeof health === 'object' ? (health as Record<string, unknown>) : {};
    return h.ok === true && typeof h.lastIndexedBlock === 'number' && h.lastIndexedBlock > 0;
}

export function mergeTimeline(lists: FeedPost[][], hidden: ReadonlySet<string> = new Set()): FeedPost[] {
    const seen = new Set<string>();
    const out: FeedPost[] = [];
    for (const p of lists.flat()) {
        if (!p || !(isTxid(p.txid) || isExternalPost(p))) continue;
        const id = p.txid.toLowerCase();
        if (seen.has(id) || hidden.has(id)) continue;
        seen.add(id);
        out.push(p);
    }
    return out.sort((a, b) => b.at - a.at || (a.txid < b.txid ? 1 : a.txid > b.txid ? -1 : 0));
}

export function nextCursor(
    prev: TimelineCursor,
    page: FeedPost[],
    got: { bmap: number; indexer: number | null; twetchNext: string | null; peck?: number; fwetch?: number; treechat?: number; hodlocker?: number; relayx?: number; coingeek?: number },
): TimelineCursor | null {
    const last = page[page.length - 1];
    const bp = prev.bp && got.bmap > 0 ? prev.bp + 1 : 0;
    const ip = got.indexer === null ? prev.ip : prev.ip && got.indexer > 0 ? prev.ip + 1 : 0;
    const tw = got.twetchNext || null;
    const pk = prev.pk && (got.peck ?? 0) > 0 ? prev.pk + 1 : 0;
    const fw = prev.fw && (got.fwetch ?? 0) > 0 ? prev.fw + 1 : 0;
    const tc = prev.tc && (got.treechat ?? 0) > 0 ? prev.tc + 1 : 0;
    const hl = prev.hl && (got.hodlocker ?? 0) > 0 ? prev.hl + 1 : 0;
    const rx = prev.rx && (got.relayx ?? 0) > 0 ? prev.rx + 1 : 0;
    const cg = prev.cg && (got.coingeek ?? 0) > 0 ? prev.cg + 1 : 0;
    const indexerMore = got.indexer !== null && ip > 0;
    if (!bp && !tw && !pk && !fw && !tc && !hl && !rx && !cg && !indexerMore) return null;
    return { ts: last?.at ?? prev.ts, txid: last?.txid ?? prev.txid, bp, ip, tw, pk, fw, tc, hl, rx, cg };
}

export function withoutAuthors(posts: FeedPost[], muted: ReadonlySet<string>): FeedPost[] {
    if (!muted.size) return posts;
    return posts.filter((p) => !authorKeys(p).some((k) => muted.has(k)));
}

export function authorKeys(p: Pick<FeedPost, 'author' | 'source'>): string[] {
    const keys: string[] = [];
    if (p.author.bapId) keys.push(`bap:${p.author.bapId}`);
    if (p.source === 'treechat') keys.push(`treechat:${p.author.name.toLowerCase()}`);
    else if (p.author.address) keys.push(p.author.address.startsWith('twetch:') ? p.author.address : `addr:${p.author.address}`);
    return keys;
}
