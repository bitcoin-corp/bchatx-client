import { sourceUrl } from './sources';
import { externalPostUrl } from './external-urls';

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 4;
export const ZOOM_STEP = 0.25;

export function clampZoom(z: number): number {
    if (!Number.isFinite(z)) return 1;
    return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
}

export function stepZoom(z: number, dir: 1 | -1): number {
    const marks = Math.round(z / ZOOM_STEP * 1000) / 1000;
    const next = dir > 0 ? Math.floor(marks + 1e-9) + 1 : Math.ceil(marks - 1e-9) - 1;
    return clampZoom(next * ZOOM_STEP);
}

export function wheelZoom(z: number, deltaY: number): number {
    return clampZoom(z * Math.exp(-deltaY * 0.0015));
}

export const toggleZoom = (z: number): number => (Math.abs(z - 1) < 0.001 ? 2 : 1);

export function clampPan(x: number, y: number, z: number, w: number, h: number): { x: number; y: number } {
    if (z <= 1) return { x: 0, y: 0 };
    const mx = ((z - 1) * w) / 2;
    const my = ((z - 1) * h) / 2;
    return { x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
}

export function neighbour<T extends { txid: string }>(list: readonly T[], txid: string, dir: 1 | -1): T | null {
    const i = list.findIndex((p) => p.txid === txid);
    if (i < 0) return null;
    return list[i + dir] ?? null;
}

export type FocusKey = 'close' | 'prev' | 'next' | 'zoom-in' | 'zoom-out' | 'reset' | null;
export function focusKey(key: string, inField = false): FocusKey {
    if (key === 'Escape') return 'close';
    if (inField) return null;
    if (key === 'ArrowLeft') return 'prev';
    if (key === 'ArrowRight') return 'next';
    if (key === '+' || key === '=') return 'zoom-in';
    if (key === '-' || key === '_') return 'zoom-out';
    if (key === '0') return 'reset';
    return null;
}

type OriginalOf = {
    txid: string; source: Parameters<typeof sourceUrl>[0]['source']; threadId: string | null;
    imported?: { url: string }; credit?: { originalUrl: string }; external?: unknown;
};

export function originalUrl(p: OriginalOf): { href: string; label: string } {
    if (p.imported?.url) return { href: p.imported.url, label: 'Open original' };
    if (p.credit?.originalUrl) return { href: p.credit.originalUrl, label: 'Open original' };
    const ext = externalPostUrl(p.txid);
    if (ext) return { href: ext, label: 'Open original' };
    if (p.source !== 'bchat' || p.external) {
        const u = sourceUrl(p);
        if (u) return { href: u, label: 'Open original' };
    }
    return { href: `https://whatsonchain.com/tx/${p.txid}`, label: 'View on chain' };
}

export const swipeCloses = (dy: number, ms: number): boolean => dy > 120 || (dy > 50 && dy / Math.max(ms, 1) > 0.6);
