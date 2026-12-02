export type ChainHeader = { height: number; time: number; num_tx: number; size: number; hash: string };
export type ChainSnapshot = {
    height: number;
    hash: string;
    lastBlockAt: number;
    lastBlockTx: number;
    lastBlockBytes: number;
    txPerSec: number | null;
    feeSatPerKb: number | null;
    blocks: { height: number; at: number; tx: number }[];
    at: number;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseHeaders(raw: unknown): ChainHeader[] {
    if (!Array.isArray(raw)) return [];
    const out: ChainHeader[] = [];
    for (const r of raw) {
        const o = (r ?? {}) as Record<string, unknown>;
        const height = num(o.height), time = num(o.time), tx = num(o.num_tx) ?? num(o.nTx), size = num(o.size);
        if (height == null || time == null || tx == null || typeof o.hash !== 'string') continue;
        out.push({ height, time, num_tx: tx, size: size ?? 0, hash: o.hash });
    }
    return out.sort((a, b) => b.height - a.height);
}

export function txPerSecond(h: ChainHeader[]): number | null {
    if (h.length < 2) return null;
    const span = h[0].time - h[h.length - 1].time;
    if (span <= 0) return null;
    const tx = h.slice(0, -1).reduce((s, b) => s + b.num_tx, 0);
    return tx / span;
}

export function feeSatPerKb(policy: unknown): number | null {
    const f = ((policy ?? {}) as { policy?: { miningFee?: { satoshis?: unknown; bytes?: unknown } } }).policy?.miningFee;
    const s = num(f?.satoshis), b = num(f?.bytes);
    return s != null && b ? (s * 1000) / b : null;
}

export function chainSnapshot(headers: ChainHeader[], fee: number | null, now: number): ChainSnapshot | null {
    const top = headers[0];
    if (!top) return null;
    return {
        height: top.height,
        hash: top.hash,
        lastBlockAt: top.time * 1000,
        lastBlockTx: top.num_tx,
        lastBlockBytes: top.size,
        txPerSec: txPerSecond(headers),
        feeSatPerKb: fee,
        blocks: headers.slice(0, 6).map((b) => ({ height: b.height, at: b.time * 1000, tx: b.num_tx })),
        at: now,
    };
}
