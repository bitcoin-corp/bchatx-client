import { cleanFreeWindow, cleanPayee, freeWindowOf, pricesOf, type Payee } from '@/lib/podcast-stream-rules';
import { previewKind } from '@/lib/podcast-preview';
import { BCHATX_ORIGIN } from '@/lib/public-bapps-rules';

export const PODCAST_PAGE = 30;
export const MIN_PODCAST_SECONDS = 60;

export interface PodcastRow {
    id: string;
    space_id: string;
    started_by: string;
    status: string;
    stopped_at: string | null;
    started_at: string;
    metadata: Record<string, unknown> | null;
    file_type?: string | null;
}

export interface PodcastSpace {
    id: string;
    title: string | null;
    host_handle: string;
    ticker: string;
    listable: boolean;
}

export interface PublicPodcast {
    id: string;
    title: string;
    host: string;
    hostIdKey: string | null;
    previewUrl: string | null;
    cover: string | null;
    duration: number | null;
    createdAt: string;
    space: string;
    guests: string[];
    free: boolean;
    access: { freeWindow: { start: number; end: number }; streamPencePerMinute: number | null; ticketPence: number | null; payable: boolean };
    nft: PodcastNft | null;
}

export interface EpisodeMeta {
    title?: string; guests?: string[]; cover?: string; free?: boolean; hidden?: boolean;
    freeWindow?: { start: number; end: number };
    streamPencePerMinute?: number;
    ticketPence?: number | null;
    payee?: Payee;
}

export function cleanEpisodeMeta(raw: unknown): EpisodeMeta {
    const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const out: EpisodeMeta = {};
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
    const title = text(o.title, 120);
    if (title) out.title = title;
    if (Array.isArray(o.guests)) {
        const g = o.guests.map((x) => text(x, 60)).filter(Boolean).slice(0, 5);
        if (g.length) out.guests = g;
    }
    if (typeof o.cover === 'string' && /^https:\/\/[^\s"'<>]{4,500}$/i.test(o.cover)) out.cover = o.cover;
    if (typeof o.free === 'boolean') out.free = o.free;
    if (typeof o.hidden === 'boolean') out.hidden = o.hidden;
    const fw = cleanFreeWindow(o.freeWindow, null);
    if (fw) out.freeWindow = fw;
    const ppm = Number(o.streamPencePerMinute);
    if (o.streamPencePerMinute !== undefined && Number.isFinite(ppm) && ppm >= 0 && ppm <= 100) out.streamPencePerMinute = Math.round(ppm * 100) / 100;
    if (o.ticketPence === null) out.ticketPence = null;
    else if (o.ticketPence !== undefined) {
        const t = Math.round(Number(o.ticketPence));
        if (Number.isFinite(t) && t >= 1 && t <= 100_000) out.ticketPence = t;
    }
    const payee = cleanPayee(o.payee);
    if (payee) out.payee = payee;
    return out;
}

export const episodeOf = (row: Pick<PodcastRow, 'metadata'>): EpisodeMeta => cleanEpisodeMeta(row.metadata?.episode);

export interface PodcastNft {
    origin: string;
    outpoint: string | null;
    price: number | null;
    contentType: 'application/json';
}

export function nftOriginOf(row: Pick<PodcastRow, 'metadata'>): string | null {
    const o = row.metadata?.nft_origin;
    return typeof o === 'string' && /^[0-9a-f]{64}_\d+$/.test(o) ? o : null;
}

export function isPublishable(row: PodcastRow, space: PodcastSpace | undefined): space is PodcastSpace {
    if (!space || !space.listable) return false;
    if (episodeOf(row).hidden) return false;
    if (row.status !== 'stopped') return false;
    if (!row.metadata || typeof row.metadata.location !== 'string' || !row.metadata.location) return false;
    if ((durationSeconds(row.metadata.duration_ns) ?? 0) < MIN_PODCAST_SECONDS) return false;
    return row.started_by.toLowerCase() === space.host_handle.toLowerCase();
}

export function durationSeconds(ns: unknown): number | null {
    const n = Number(ns);
    return Number.isFinite(n) && n > 0 ? Math.round(n / 1e9) : null;
}

export function toPodcast(row: PodcastRow, space: PodcastSpace, opts: { slug: string | null; cover: string | null }): PublicPodcast {
    const host = space.host_handle.replace(/^[@$]/, '').toLowerCase();
    const ep = episodeOf(row);
    return {
        id: row.id,
        title: ep.title || (space.title ?? '').trim() || `$${host}'s Space`,
        host,
        hostIdKey: null,
        previewUrl: previewKind(row.file_type, row.metadata?.location) ? `${BCHATX_ORIGIN}/api/public/podcasts/${row.id}/preview` : null,
        cover: ep.cover ?? opts.cover,
        duration: durationSeconds(row.metadata?.duration_ns),
        createdAt: row.stopped_at ?? row.started_at,
        space: opts.slug || space.ticker.toLowerCase(),
        guests: ep.guests ?? [],
        free: ep.free === true,
        access: accessSummary(ep, durationSeconds(row.metadata?.duration_ns)),
        nft: (() => { const origin = nftOriginOf(row); return origin ? { origin, outpoint: null, price: null, contentType: 'application/json' as const } : null; })(),
    };
}

export function podcastCursor(raw: string | null | undefined): number {
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 && n < 100000 ? n : 0;
}

export function isPodcastId(raw: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
}

export function accessSummary(ep: EpisodeMeta, durationSec: number | null): PublicPodcast['access'] {
    const p = pricesOf(ep, durationSec);
    return { freeWindow: freeWindowOf(ep.freeWindow, durationSec), streamPencePerMinute: p.streamPencePerMinute, ticketPence: p.ticketPence, payable: !!ep.payee && ep.free !== true };
}
