import type { Source } from './sources';

export type AppTileId = Source | 'all';

export const APP_TILE_ART: Partial<Record<Source, string>> = {
    bchat: '/apps/bchat.png',
    twetch: '/apps/twetch.svg',
    treechat: '/apps/treechat.svg',
    peck: '/apps/peck.png',
    relayx: '/apps/relayx.png',
    coingeek: '/apps/coingeek.png',
    fwetch: '/apps/fwetch.png',
};

export const RECENT_APPS_KEY = 'bchat.feed.recentApps.v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type RecentApps = Record<string, number>;

export function loadRecent(store: Store | null | undefined): RecentApps {
    try {
        const raw = JSON.parse(store?.getItem(RECENT_APPS_KEY) || '{}') as unknown;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        const out: RecentApps = {};
        for (const [k, v] of Object.entries(raw)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
        return out;
    } catch { return {}; }
}

export function markUsed(store: Store | null | undefined, id: AppTileId, now = Date.now()): RecentApps {
    const next = { ...loadRecent(store), [id]: now };
    try { store?.setItem(RECENT_APPS_KEY, JSON.stringify(next)); } catch {  }
    return next;
}

export function orderApps<T extends { id: AppTileId }>(apps: readonly T[], recent: RecentApps): T[] {
    return apps
        .map((a, i) => ({ a, i }))
        .sort((x, y) => {
            if (x.a.id === 'all') return -1;
            if (y.a.id === 'all') return 1;
            const rx = recent[x.a.id] ?? 0, ry = recent[y.a.id] ?? 0;
            return ry - rx || x.i - y.i;
        })
        .map((e) => e.a);
}
