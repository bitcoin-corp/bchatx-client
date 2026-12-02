import type { FeedPost } from './post';

export const EXTERNAL_PREFIXES = ['bmovies:', 'b0x:', 'b3d:', 'bradio:', 'coingeek:', 'x:', 'yt:'] as const;

export const isExternalPost = (p: Pick<FeedPost, 'txid'>): boolean => EXTERNAL_PREFIXES.some((x) => p.txid.startsWith(x));

export function mergeExternal(chain: FeedPost[], chainMore: boolean, external: FeedPost[], before: number | null) {
    const floor = chainMore && chain.length ? Math.min(...chain.map((p) => p.at)) : -Infinity;
    const ceil = before ?? Infinity;
    const ext = external.filter((p) => p.at < ceil && p.at >= floor);
    const posts = [...chain, ...ext].sort((a, b) => b.at - a.at);
    return { posts, before: Number.isFinite(floor) ? floor : 1 };
}

export function encodeMergedCursor(page: number | null, before: number | null): string | null {
    return page == null ? null : before == null ? String(page) : `${page}~${before}`;
}

export function parseMergedCursor(raw: string | null | undefined): { page: string | null; before: number | null } {
    if (!raw) return { page: null, before: null };
    const [page, b] = raw.split('~');
    const before = Number(b);
    return { page: page || null, before: b && Number.isSafeInteger(before) && before > 0 ? before : null };
}
