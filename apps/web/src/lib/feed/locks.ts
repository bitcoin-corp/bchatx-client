import { isTxid } from './post';

export type PostLock = {
  lockTxid: string;
  postTxid: string;
  satoshis: number;
  until: number;
  address: string;
};

export type LockSummary = { total: number; lockers: number; score: number };

export function summarizeLocks(locks: PostLock[], height: number): LockSummary {
  const seen = new Set<string>();
  const lockers = new Set<string>();
  let total = 0;
  let score = 0;
  for (const l of locks) {
    if (seen.has(l.lockTxid) || l.until <= height) continue;
    seen.add(l.lockTxid);
    lockers.add(l.address);
    total += l.satoshis;
    score += l.satoshis * (l.until - height);
  }
  return { total, lockers: lockers.size, score };
}

export function rankByLocked<T extends { txid: string; at: number }>(
  posts: T[],
  summaries: Record<string, LockSummary | undefined>,
): T[] {
  const s = (p: T) => summaries[p.txid]?.score ?? 0;
  return [...posts].sort((a, b) => s(b) - s(a) || b.at - a.at);
}

export const unlockDate = (blocks: number, now = Date.now()) => new Date(now + blocks * 10 * 60 * 1000);

export function formatLocked(sats: number): string {
  if (sats >= 100_000) {
    const bsv = sats / 1e8;
    return `${bsv >= 1 ? bsv.toFixed(2) : Number(bsv.toFixed(4)).toString()} BSV`;
  }
  return `${sats.toLocaleString()} sats`;
}

export function lockCandidates(body: unknown): string[] {
  const rec = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const out: string[] = [];
  for (const r of arr(rec(body).results).map(rec)) {
    const txid = String(rec(r.tx).h ?? r._id ?? '');
    if (!isTxid(txid)) continue;
    const hasLock = arr(r.out).some((o) => {
      const e = rec(rec(rec(o).xput).e);
      return Number(e.v) > 0 && !e.a;
    });
    if (hasLock) out.push(txid.toLowerCase());
  }
  return [...new Set(out)];
}
