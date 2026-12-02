import { lookOf } from './room-look';
export const ROOM_DEFAULT_BANNERS: Readonly<Record<string, string>> = {
    LOUNGE: '/rooms/lounge-banner.webp',
};

function safeImage(v: unknown): string | null {
    const c = typeof v === 'string' ? v.trim() : '';
    if (!c || c.length > 2048) return null;
    if (/^https:\/\/[^\s"'<>]+$/i.test(c)) return c;
    if (/^\/(?!\/)[^\s"'<>]*$/.test(c)) return c;
    return null;
}

export function roomCoverOf(metadata: unknown, ticker?: string | null): string | null {
    const m = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {};
    const own = safeImage(m.banner) ?? safeImage(m.cover) ?? lookOf(m)?.roomArt ?? null;
    if (own) return own;
    const t = (ticker || '').trim().replace(/^\$/, '').toUpperCase();
    return (t && ROOM_DEFAULT_BANNERS[t]) || null;
}

export function bannerUrlOf(handle: string, bannerAt: string | null | undefined): string | null {
    const h = handle.trim().replace(/^[$@]/, '').toLowerCase();
    if (!bannerAt || !/^[a-z0-9_.-]{1,64}$/.test(h)) return null;
    return `/api/public/banner/${encodeURIComponent(h)}?v=${encodeURIComponent(bannerAt)}`;
}

export function coverOf(input: { roomMetadata: unknown; host: string; hostBannerAt?: string | null; ticker?: string | null }): string | null {
    return roomCoverOf(input.roomMetadata, input.ticker) ?? bannerUrlOf(input.host, input.hostBannerAt);
}
