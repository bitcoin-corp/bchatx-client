import { normHandle } from '@/lib/norm-handle';
import { namedSpacePath } from '@/lib/space-invite-rules';

export type OnStageMap = Record<string, string>;

export const ALWAYS_IN_SPACE: Readonly<Record<string, string>> = {
    bwalletx: 'LOUNGE',
    bwallet: 'LOUNGE',
};

export interface StageRow {
    handle: string;
    role: string;
    ticker: string;
    listable: boolean;
}

const ON_STAGE = new Set(['host', 'speaker']);

export function buildOnStageMap(rows: StageRow[], live: (h: string) => string = (h) => h): OnStageMap {
    const out: OnStageMap = {};
    for (const r of rows) {
        if (!r.listable || !ON_STAGE.has(r.role)) continue;
        const h = normHandle(live(normHandle(r.handle)));
        const t = (r.ticker || '').trim().replace(/^\$/, '').toUpperCase();
        if (!h || !t || out[h]) continue;
        out[h] = t;
    }
    for (const [h, t] of Object.entries(ALWAYS_IN_SPACE)) if (!out[h]) out[h] = t;
    return out;
}

export function inSpaceTicker(map: OnStageMap | null | undefined, raw: string | null | undefined): string | null {
    const h = normHandle((raw || '').replace(/^@/, ''));
    if (!h) return null;
    return map?.[h] ?? ALWAYS_IN_SPACE[h] ?? null;
}

export function inSpaceHref(ticker: string): string {
    return namedSpacePath(ticker);
}

export const RING_GRADIENT = 'linear-gradient(135deg, #F2C230, #E6B020)';

export function ringGeometry(size: number): { ring: number; gap: number; badge: number } {
    const ring = size >= 64 ? 4 : size >= 28 ? 3 : 2;
    const gap = size >= 28 ? 2 : 1;
    const badge = Math.max(12, Math.round(size * 0.3));
    return { ring, gap, badge };
}
