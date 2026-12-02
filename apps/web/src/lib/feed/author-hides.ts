import type { FeedPost } from './post';
import { isP2pkhAddress, TREECHAT_RELAY_ADDRESSES } from './tip';

export type HideEntry = { tx: string; address: string };

export function authorSigningAddress(p: Pick<FeedPost, 'source' | 'author'>): string | null {
    if (p.source === 'treechat') return null;
    const a = p.author.address;
    if (!isP2pkhAddress(a) || TREECHAT_RELAY_ADDRESSES.includes(a)) return null;
    return a;
}

export function authorHiddenTxids(posts: Pick<FeedPost, 'txid' | 'source' | 'author'>[], hides: HideEntry[]): Set<string> {
    const by = new Map<string, Set<string>>();
    for (const h of hides) {
        if (!h || typeof h.tx !== 'string' || typeof h.address !== 'string') continue;
        const k = h.tx.toLowerCase();
        (by.get(k) ?? by.set(k, new Set()).get(k)!).add(h.address);
    }
    const out = new Set<string>();
    for (const p of posts) {
        const id = p.txid.toLowerCase();
        const signer = authorSigningAddress(p);
        if (signer && by.get(id)?.has(signer)) out.add(id);
    }
    return out;
}

export function parseHides(body: unknown): HideEntry[] {
    const list = (body as { hidden?: unknown })?.hidden;
    if (!Array.isArray(list)) return [];
    return list.flatMap((h) => {
        const r = h as Record<string, unknown>;
        return typeof r?.tx === 'string' && /^[0-9a-f]{64}$/i.test(r.tx) && typeof r.address === 'string'
            ? [{ tx: r.tx.toLowerCase(), address: r.address }]
            : [];
    });
}
