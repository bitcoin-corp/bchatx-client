export const SEGMENT_SECONDS = 10;
export const DEFAULT_PENCE_PER_MINUTE = 1;
export const DEFAULT_FREE_WINDOW = { start: 0, end: 60 } as const;
export const TICKET_DEFAULT_PCT = 40;
export const MAX_FREE_SECONDS = 300;
export const STREAM_KEY_PROTOCOL: [2, string] = [2, 'podcast stream key'];
export const TICKET_TTL_MS = 24 * 60 * 60_000;
export const PRICE_TOLERANCE = 0.9;

export type FreeWindow = { start: number; end: number };

export function cleanFreeWindow(raw: unknown, durationSec: number | null): FreeWindow | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    let start = Math.floor(Number(o.start));
    let end = Math.floor(Number(o.end));
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const d = durationSec && durationSec > 0 ? Math.floor(durationSec) : Infinity;
    start = Math.max(0, Math.min(start, d));
    end = Math.min(end, d, start + MAX_FREE_SECONDS);
    return end > start ? { start, end } : null;
}

export function freeWindowOf(raw: unknown, durationSec: number | null): FreeWindow {
    return cleanFreeWindow(raw, durationSec) ?? cleanFreeWindow(DEFAULT_FREE_WINDOW, durationSec) ?? { start: 0, end: 0 };
}

export function segmentSpan(durations: number[], n: number): { t0: number; t1: number } {
    let t0 = 0;
    for (let i = 0; i < n; i++) t0 += durations[i] ?? 0;
    return { t0, t1: t0 + (durations[n] ?? 0) };
}
export function isFreeSegment(durations: number[], n: number, w: FreeWindow): boolean {
    if (n < 0 || n >= durations.length || w.end <= w.start) return false;
    const { t0, t1 } = segmentSpan(durations, n);
    return t0 >= w.start && t1 <= w.end + 0.5;
}

export const penceToSats = (pence: number, gbpPerBsv: number) => Math.max(1, Math.ceil(((pence / 100) / gbpPerBsv) * 1e8));

export function satsPerSegment(pencePerMinute: number, segmentSeconds: number, gbpPerBsv: number): number {
    return penceToSats((pencePerMinute * segmentSeconds) / 60, gbpPerBsv);
}

export function defaultTicketPence(durationSec: number | null, pencePerMinute: number, pct = TICKET_DEFAULT_PCT): number | null {
    if (!durationSec || durationSec <= 0 || !(pencePerMinute > 0)) return null;
    return Math.max(1, Math.round(((durationSec / 60) * pencePerMinute * pct) / 100));
}

export function pricesOf(ep: { streamPencePerMinute?: number; ticketPence?: number | null }, durationSec: number | null) {
    const streamPencePerMinute = ep.streamPencePerMinute ?? DEFAULT_PENCE_PER_MINUTE;
    const ticketPence = ep.ticketPence === null ? null : (ep.ticketPence ?? defaultTicketPence(durationSec, streamPencePerMinute));
    return { streamPencePerMinute: streamPencePerMinute > 0 ? streamPencePerMinute : null, ticketPence };
}

export const capReached = (paidSats: number, ticketSats: number | null) => ticketSats != null && ticketSats > 0 && paidSats >= ticketSats;

export type Payee = { identityKey?: string; address?: string };
const ADDRESS_RE = /^1[1-9A-HJ-NP-Za-km-z]{25,34}$/;
const PUBKEY_RE = /^0[23][0-9a-f]{64}$/i;
export function cleanPayee(raw: unknown): Payee | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    const out: Payee = {};
    if (typeof o.identityKey === 'string' && PUBKEY_RE.test(o.identityKey)) out.identityKey = o.identityKey.toLowerCase();
    if (typeof o.address === 'string' && ADDRESS_RE.test(o.address)) out.address = o.address;
    return out.identityKey || out.address ? out : null;
}

export const segmentSigMessage = (trackId: string, n: number, txid: string) => `${trackId}:${n}:${txid}`;
export const freeSigMessage = (trackId: string, n: number) => `free:${trackId}:${n}`;

export type StreamInfo = { segments: number; segmentSeconds: number; durations: number[]; mime: string };
export function buildManifest(o: {
    origin: string; id: string; title: string; host: string; cover: string | null;
    stream: StreamInfo; satsPerSegment: number | null; free: FreeWindow;
}) {
    const base = `${o.origin}/api/public/podcasts/${o.id}`;
    const seconds = Math.round(o.stream.durations.reduce((a, b) => a + b, 0));
    const freeSegments = o.stream.durations.map((_, n) => n).filter((n) => isFreeSegment(o.stream.durations, n, o.free));
    return {
        v: 1,
        albumId: o.id,
        title: o.title,
        artist: o.host,
        ...(o.cover ? { cover: o.cover } : {}),
        satsPerSegment: o.satsPerSegment ?? 0,
        segmentSeconds: o.stream.segmentSeconds,
        mime: o.stream.mime,
        keyProtocol: STREAM_KEY_PROTOCOL,
        endpoint: `${base}/stream`,
        payto: `${base}/stream/payto`,
        free: `${base}/stream/free`,
        base: `${base}/stream/`,
        paths: { init: 'init', segment: 'seg/<n>' },
        freeWindow: o.free,
        freeSegments,
        tracks: [{ n: 1, trackId: o.id, title: o.title, segments: o.stream.segments, durations: o.stream.durations, seconds }],
    };
}
