import { normHandle } from '@/lib/norm-handle';
import type { BrandTheme } from '@/lib/brandStages';

export interface OfficialProfile {
    handle: string;
    handles: string[];
    name: string;
    bio: string;
    links: { label: string; href: string }[];
    feedAddresses: string[];
    bapIds: string[];
    mark: 'b' | null;
    avatar?: string;
    theme?: BrandTheme;
    shareImage?: { url: string; width: number; height: number; alt: string };
    banner: string;
    bannerJpg: string;
    emptyPosts?: { title: string; body: string };
}

const BWALLETX: OfficialProfile = {
    handle: 'bwalletx',
    handles: ['bwalletx', 'bwallet'],
    name: 'bWalletX',
    bio: 'The official bWalletX account. Our own BRC-100 Bitcoin wallet for web, Chrome, iOS and Android. News, the blog and the bWallet Lounge live here.',
    links: [
        { label: 'bwalletx.com', href: 'https://bwalletx.com' },
        { label: 'Blog', href: 'https://bwalletx.com/blog' },
        { label: 'Open the wallet', href: 'https://web.bwalletx.com' },
    ],
    feedAddresses: ['1NXu9dcUrdZBXGse1v6nPPVjkhd61S5mwU', '1Q2wjA6j2ZFPw6o5iVusBgTDxMLSv93Gfq'],
    bapIds: ['2dwb1mibJMCwgkD4FNBrJUhruZ6e'],
    mark: 'b',
    banner: '/brand/bwalletx-banner-v2.webp',
    bannerJpg: '/brand/bwalletx-banner-v2.jpg',
};

export const BCHATX_FEED_ADDRESSES: readonly string[] = [];
export const BCHATX_BAP_IDS: readonly string[] = [];

const BCHATX: OfficialProfile = {
    handle: 'bchatx',
    handles: ['bchatx'],
    name: 'bChatX',
    bio: 'The official bChatX account. Chat, Spaces and the feed for Bitcoin people, built on BSV. Rooms, live audio Spaces and posts that pay.',
    links: [
        { label: 'bchatx.com', href: 'https://www.bchatx.com' },
        { label: 'Spaces', href: 'https://www.bchatx.com/spaces' },
        { label: 'bWallet Lounge', href: 'https://www.bchatx.com/s/lounge' },
        { label: 'Get bWalletX', href: 'https://bwalletx.com/download' },
    ],
    feedAddresses: [...BCHATX_FEED_ADDRESSES],
    bapIds: [...BCHATX_BAP_IDS],
    mark: 'b',
    banner: '/brand/bchatx-banner.webp',
    bannerJpg: '/brand/bchatx-banner.jpg',
    emptyPosts: { title: 'bChatX news is coming here', body: 'Updates, new features and live Spaces from the bChatX team will post here. Follow to see them first.' },
};

const FWUIT: OfficialProfile = {
    handle: 'fwuit',
    handles: ['fwuit'],
    name: 'FWUIT',
    bio: '1,000 fruity friends. Play the game.',
    links: [
        { label: 'FWUIT', href: '/fwuit' },
        { label: 'Play the game', href: '/fwuit/play' },
    ],
    feedAddresses: [],
    bapIds: [],
    mark: null,
    avatar: '/fwuit/profile/fwuit-avatar-v1.png',
    theme: 'fwuit',
    banner: '/fwuit/og/fwuit-share-v1.png',
    bannerJpg: '/fwuit/og/fwuit-share-v1.png',
    shareImage: {
        url: '/fwuit/og/fwuit-share-v1.png',
        width: 1200,
        height: 630,
        alt: 'FWUIT: a bunch of smiling cartoon fruit in hats, crowns and shades. 1,000 fruity friends. Play the game.',
    },
    emptyPosts: { title: 'Nothing posted yet', body: 'The fruit are busy. Play the game at /fwuit/play.' },
};

export const OFFICIAL_PROFILES: readonly OfficialProfile[] = [BWALLETX, BCHATX, FWUIT];

export function officialProfileFor(raw: string | null | undefined): OfficialProfile | null {
    const h = normHandle(decodeSafe(raw ?? '').trim().replace(/^@/, ''));
    if (!h) return null;
    return OFFICIAL_PROFILES.find((p) => p.handles.includes(h)) ?? null;
}

export function officialAuthorFor(author: { address?: string | null; bapId?: string | null } | null | undefined): OfficialProfile | null {
    if (!author) return null;
    const addr = (author.address ?? '').trim();
    const bap = (author.bapId ?? '').trim();
    return OFFICIAL_PROFILES.find((p) => (!!addr && p.feedAddresses.includes(addr)) || (!!bap && p.bapIds.includes(bap))) ?? null;
}

export type ExternalFeed = 'bmovies' | 'b0x' | 'b3d' | 'bradio' | 'coingeek' | 'x' | 'youtube';
export const EXTERNAL_FEEDS: Readonly<Record<string, ExternalFeed>> = { bmovies: 'bmovies', clawminer: 'b0x', b3d: 'b3d', bradio: 'bradio', coingeek: 'coingeek' };

export function externalFeedFor(raw: string | null | undefined): ExternalFeed | null {
    const h = normHandle(decodeSafe(raw ?? '').trim().replace(/^@/, ''));
    return (h && Object.prototype.hasOwnProperty.call(EXTERNAL_FEEDS, h)) ? EXTERNAL_FEEDS[h] : null;
}

function decodeSafe(s: string): string {
    try { return decodeURIComponent(s); } catch { return s; }
}

export interface LiveSpaceCandidate {
    space_id: string;
    ticker: string;
    room_name: string;
    title: string | null;
    host_handle: string;
    status: 'live' | 'ended';
    started_at: string;
    listable: boolean;
    speakers: number;
    listeners: number;
}

export interface ProfileLiveCard {
    ticker: string;
    title: string;
    room_name: string;
    host: string;
    hosted: boolean;
    speakers: number;
    listeners: number;
    started_at: string;
    join_url: string;
}

export function pickPinnedSpaces(handles: string[], candidates: LiveSpaceCandidate[]): ProfileLiveCard[] {
    const mine = new Set(handles.map((h) => normHandle(h)).filter(Boolean));
    const seen = new Set<string>();
    const kept = candidates.filter((c) => {
        if (c.status !== 'live' || !c.listable || c.speakers + c.listeners <= 0) return false;
        if (seen.has(c.space_id)) return false;
        seen.add(c.space_id);
        return true;
    });
    const hosted = (c: LiveSpaceCandidate) => mine.has(normHandle(c.host_handle));
    kept.sort((a, b) => Number(hosted(b)) - Number(hosted(a)) || b.started_at.localeCompare(a.started_at));
    return kept.map((c) => ({
        ticker: c.ticker,
        title: c.title?.trim() || c.room_name,
        room_name: c.room_name,
        host: normHandle(c.host_handle),
        hosted: hosted(c),
        speakers: c.speakers,
        listeners: c.listeners,
        started_at: c.started_at,
        join_url: `/spaces/${encodeURIComponent(c.ticker)}`,
    }));
}

export function listeningLine(card: Pick<ProfileLiveCard, 'speakers' | 'listeners'>): string {
    const n = card.speakers + card.listeners;
    return `${n.toLocaleString('en-GB')} listening`;
}
