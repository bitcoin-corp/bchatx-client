import type { FeedPost, SpacePostInfo } from './post';
import type { PublicSpaceCard } from '../spaces-directory-rules';
import type { PublicPodcast } from '../public-podcasts-rules';
import type { ScheduleSlot } from '../space-reminder-rules';
import { nextOccurrence } from '../space-reminder-rules';

export const BRADIO_PREFIX = 'bradio:';
export const UPCOMING_MS = 48 * 3600_000;
export const HOME_RECORDING_MS = 24 * 3600_000;
const MAX_UPCOMING = 6;

type Author = FeedPost['author'];

export const spacePath = (ticker: string): string => `/s/${encodeURIComponent(ticker.trim().replace(/^\$/, '').toLowerCase())}`;
export const spaceEpisodePath = (ticker: string, slug: string): string => `${spacePath(ticker)}/${encodeURIComponent(slug)}`;

const cleanHost = (h: string): string => h.trim().replace(/^[@$]/, '').toLowerCase();
const TICKER_RE = /^[A-Za-z0-9_-]{1,32}$/;
const SLUG_RE = /^[A-Za-z0-9_-]{1,64}$/;

function post(id: string, text: string, at: number, author: Author, space: SpacePostInfo): FeedPost {
    return {
        txid: `${BRADIO_PREFIX}${id}`, text, images: [], media: [], links: [], app: 'bchatx.com',
        source: 'bradio', external: 'bradio', threadId: null, replyTo: null, author, at, likes: 0, replies: 0, space,
    };
}

export function livePost(card: PublicSpaceCard, author: Author, now: number): FeedPost | null {
    if (card.always_open || card.ended_at || !TICKER_RE.test(card.ticker)) return null;
    const host = cleanHost(card.host);
    return post(`live:${card.ticker.toLowerCase()}`, `LIVE: ${card.title}`, now, author, {
        kind: 'live', ticker: card.ticker, roomName: card.room_name, title: card.title, host,
        hostName: card.host_name, hostAvatar: card.host_avatar, listeners: card.listeners, speakers: card.speakers,
        stage: card.stage, entryLine: card.entry_line, url: spacePath(card.ticker), startsAt: card.started_at,
        duration: null, owned: false, previewUrl: null,
    });
}

export function upcomingPosts(slots: readonly ScheduleSlot[], tz: string, author: Author, now: number): FeedPost[] {
    const due = slots
        .map((slot) => ({ slot, at: nextOccurrence(slot, tz, new Date(now)) }))
        .filter((x): x is { slot: ScheduleSlot; at: Date } => !!x.at && x.at.getTime() - now <= UPCOMING_MS && TICKER_RE.test(x.slot.room))
        .sort((a, b) => a.at.getTime() - b.at.getTime())
        .slice(0, MAX_UPCOMING);
    return due.map(({ slot, at }, i) => post(`next:${slot.room.toLowerCase()}:${encodeURIComponent(slot.id)}`, `Coming up: ${slot.title}`,
        now - 1_000 - i, author, {
            kind: 'upcoming', ticker: slot.room, roomName: slot.room, title: slot.title, host: slot.host ? cleanHost(slot.host) : null,
            hostName: null, hostAvatar: null, listeners: 0, speakers: 0, stage: [], entryLine: null, url: spacePath(slot.room),
            startsAt: at.toISOString(), duration: slot.durationMin * 60, owned: false, previewUrl: null, blurb: slot.blurb || null,
        }));
}

export interface BookedSlot { id: string; ticker: string; roomName: string | null; title: string; host: string; startsAt: string; durationMin: number }
export const BOOKED_AHEAD_MS = 14 * 24 * 3600_000;

export function bookedPosts(slots: readonly BookedSlot[], author: Author, now: number): FeedPost[] {
    return slots
        .filter((b) => TICKER_RE.test(b.ticker) && Date.parse(b.startsAt) > now && Date.parse(b.startsAt) - now <= BOOKED_AHEAD_MS)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
        .slice(0, MAX_UPCOMING)
        .map((b, i) => post(`next:${b.ticker.toLowerCase()}:${encodeURIComponent(`booking-${b.id}`)}`, `Coming up: ${b.title}`, now - 1_000 - i, author, {
            kind: 'upcoming', ticker: b.ticker, roomName: b.roomName ?? b.ticker, title: b.title, host: cleanHost(b.host),
            hostName: null, hostAvatar: null, listeners: 0, speakers: 0, stage: [], entryLine: null, url: spacePath(b.ticker),
            startsAt: b.startsAt, duration: b.durationMin * 60, owned: false, previewUrl: null, blurb: null,
        }));
}

export function recordingPost(p: PublicPodcast, where: { ticker: string; slug: string | null }, author: Author): FeedPost | null {
    if (!TICKER_RE.test(where.ticker) || (where.slug && !SLUG_RE.test(where.slug))) return null;
    const at = Date.parse(p.createdAt);
    if (!Number.isFinite(at)) return null;
    const id = `rec:${where.ticker.toLowerCase()}:${where.slug ?? '-'}:${p.id}`;
    return post(id, `Recording: ${p.title}`, at, author, {
        kind: 'recording', ticker: where.ticker, roomName: where.ticker.toUpperCase(), title: p.title, host: p.host,
        hostName: null, hostAvatar: p.cover, listeners: 0, speakers: 0, stage: [], entryLine: null,
        url: where.slug ? spaceEpisodePath(where.ticker, where.slug) : spacePath(where.ticker),
        startsAt: p.createdAt, duration: p.duration, owned: !!p.nft, previewUrl: p.previewUrl,
    });
}

export function bradioPostUrl(txid: string): string | null {
    if (!txid.startsWith(BRADIO_PREFIX)) return null;
    const [kind, ticker, slug] = txid.slice(BRADIO_PREFIX.length).split(':');
    if (!ticker || !TICKER_RE.test(ticker)) return null;
    if (kind === 'rec' && slug && slug !== '-' && SLUG_RE.test(slug)) return spaceEpisodePath(ticker, slug);
    return kind === 'live' || kind === 'next' || kind === 'rec' ? spacePath(ticker) : null;
}

export type SpaceSources = {
    live: readonly PublicSpaceCard[];
    recordings: readonly { podcast: PublicPodcast; ticker: string; slug: string | null }[];
};

export function bradioPosts(src: SpaceSources & { slots: readonly ScheduleSlot[]; tz: string; booked?: readonly BookedSlot[] }, author: Author, now: number): FeedPost[] {
    const live = src.live.map((c) => livePost(c, author, now)).filter((p): p is FeedPost => !!p);
    const next = [...upcomingPosts(src.slots, src.tz, author, now), ...bookedPosts(src.booked ?? [], author, now)];
    const recs = src.recordings.map((r) => recordingPost(r.podcast, r, author)).filter((p): p is FeedPost => !!p);
    return dedupe([...live, ...next, ...recs]).sort((a, b) => b.at - a.at);
}

export function hostSpacePosts(handle: string, src: SpaceSources, author: Author, now: number): FeedPost[] {
    const h = cleanHost(handle);
    const live = src.live.filter((c) => cleanHost(c.host) === h).map((c) => livePost(c, author, now)).filter((p): p is FeedPost => !!p);
    const recs = src.recordings.filter((r) => r.podcast.host === h)
        .map((r) => recordingPost(r.podcast, r, author)).filter((p): p is FeedPost => !!p);
    return dedupe([...live, ...recs]).sort((a, b) => b.at - a.at);
}

export function homeSpacePosts(src: SpaceSources, author: Author, now: number): FeedPost[] {
    const live = src.live.map((c) => livePost(c, author, now)).filter((p): p is FeedPost => !!p);
    const recs = src.recordings.filter((r) => now - Date.parse(r.podcast.createdAt) <= HOME_RECORDING_MS)
        .map((r) => recordingPost(r.podcast, r, author)).filter((p): p is FeedPost => !!p);
    return dedupe([...live, ...recs]).sort((a, b) => b.at - a.at);
}

function dedupe(posts: FeedPost[]): FeedPost[] {
    const seen = new Set<string>();
    return posts.filter((p) => (seen.has(p.txid) ? false : (seen.add(p.txid), true)));
}

export const listeningText = (n: number): string => `${n.toLocaleString('en-GB')} listening`;
export function durationText(seconds: number | null): string | null {
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
    const m = Math.round(seconds / 60);
    return m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
