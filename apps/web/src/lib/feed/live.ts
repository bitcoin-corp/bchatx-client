import type { FeedPost, Source } from './post';
import { authorKeys } from './timeline';

export const LIVE_SOURCES: readonly Source[] = ['bchat', 'twetch', 'treechat', 'peck', 'fwetch', 'hodlocker', 'relayx', 'other'];
export const LIVE_FILTERS = ['all', 'bchat', 'twetch', 'treechat', 'peck'] as const;
export type LiveFilter = (typeof LIVE_FILTERS)[number];

export const LIVE_MAX_LINES = 200;
export const LIVE_TEXT_MAX = 240;
export const LIVE_POLL_MS = 3_000;

export type LiveLine = {
    txid: string;
    source: Source;
    app: string;
    who: string;
    text: string;
    at: number;
    strong: boolean;
    href: string;
    keys: string[];
};

const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]/g;

export function cleanText(raw: unknown, max = LIVE_TEXT_MAX): string {
    if (typeof raw !== 'string') return '';
    const flat = raw.replace(UNSAFE, '').replace(/\s+/g, ' ').trim();
    const chars = [...flat];
    return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : flat;
}

export function shortAddress(a: string): string {
    return a.length > 12 ? `${a.slice(0, 5)}…${a.slice(-4)}` : a;
}

const isTxid = (t: unknown): t is string => typeof t === 'string' && /^[0-9a-f]{64}$/i.test(t);

export function toLiveLine(p: FeedPost): LiveLine | null {
    if (!p || !isTxid(p.txid) || p.external) return null;
    if (!LIVE_SOURCES.includes(p.source)) return null;
    if (p.language === 'slur') return null;
    const name = cleanText(p.author?.handle ? `@${p.author.handle}` : p.author?.name, 24);
    const who = name || shortAddress(cleanText(p.author?.address, 64)) || 'anon';
    const text = cleanText(p.text) || (p.media?.length ? '[media]' : '');
    if (!text) return null;
    const app = cleanText(p.source === 'other' ? p.app || 'other' : p.source, 10).toUpperCase();
    return {
        txid: p.txid.toLowerCase(),
        source: p.source,
        app,
        who,
        text,
        at: Number.isFinite(p.at) ? p.at : 0,
        strong: p.language === 'strong',
        href: `/feed/p/${p.txid.toLowerCase()}${p.twetchId ? `?tw=${p.twetchId}` : ''}`,
        keys: p.author ? authorKeys(p) : [],
    };
}

export function toLiveLines(posts: FeedPost[], hidden: (txid: string) => boolean = () => false): LiveLine[] {
    const seen = new Set<string>();
    const out: LiveLine[] = [];
    for (const p of posts) {
        const l = toLiveLine(p);
        if (!l || seen.has(l.txid) || hidden(l.txid)) continue;
        seen.add(l.txid);
        out.push(l);
    }
    return out.sort((a, b) => b.at - a.at);
}

export function mergeLive(
    stream: (LiveLine & { arrived: number })[],
    snapshot: LiveLine[],
    now: number,
    cap = LIVE_MAX_LINES,
): { stream: (LiveLine & { arrived: number })[]; added: number } {
    const have = new Set(stream.map((l) => l.txid));
    const fresh = snapshot.filter((l) => !have.has(l.txid)).sort((a, b) => b.at - a.at).map((l) => ({ ...l, arrived: now }));
    if (!fresh.length) return { stream, added: 0 };
    return { stream: [...fresh, ...stream].slice(0, cap), added: fresh.length };
}

export function perMinute(lines: Pick<LiveLine, 'at'>[], now: number, windowMs = 60_000): number {
    return lines.filter((l) => l.at <= now + 60_000 && now - l.at < windowMs).length;
}

export function parseLiveFilter(v: unknown): LiveFilter {
    return (LIVE_FILTERS as readonly string[]).includes(String(v)) ? (v as LiveFilter) : 'all';
}

export function filterLive<L extends Pick<LiveLine, 'source' | 'keys' | 'txid'>>(
    lines: L[],
    f: LiveFilter,
    muted: ReadonlySet<string> = new Set(),
    hiddenLocal: ReadonlySet<string> = new Set(),
): L[] {
    return lines.filter((l) => (f === 'all' || l.source === f) && !hiddenLocal.has(l.txid) && !l.keys.some((k) => muted.has(k)));
}

export function clock(at: number): string {
    const d = new Date(at);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
