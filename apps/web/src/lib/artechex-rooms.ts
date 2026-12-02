import { isArtechexHost } from '@/lib/app-hosts';
import { siteOrigin } from '@/lib/room-look';
import { artechexAssistantWording } from '@/lib/artechex-copy';

export const ARTECHEX_ROOM_SITE = 'https://artechex.com';

export function isArtechexRoom(metadata: unknown): boolean {
    const m = (metadata && typeof metadata === 'object' ? metadata : {}) as { site?: unknown };
    return siteOrigin(m.site) === ARTECHEX_ROOM_SITE;
}

export function roomShownOnHost(metadata: unknown, host: string | null | undefined): boolean {
    return isArtechexHost(host) ? isArtechexRoom(metadata) : true;
}

export function roomsForHost<T extends { metadata?: unknown }>(rooms: readonly T[], host: string | null | undefined): T[] {
    if (!isArtechexHost(host)) return [...rooms];
    return rooms.filter((r) => isArtechexRoom(r.metadata));
}

export function withoutArtechexRooms<T extends { metadata?: unknown }>(rooms: readonly T[]): T[] {
    return rooms.filter((r) => !isArtechexRoom(r.metadata));
}

export function roomSiteForHost(host: string | null | undefined): string | null {
    return isArtechexHost(host) ? ARTECHEX_ROOM_SITE : null;
}

export function withHostSite<M extends Record<string, unknown>>(metadata: M, host: string | null | undefined): M {
    const site = roomSiteForHost(host);
    return site ? { ...metadata, site } : metadata;
}

export function layoutForRoom(metadata: unknown): 'family' | 'contract' {
    return isArtechexRoom(metadata) ? 'contract' : 'family';
}

export function assistantWordingFor(host: string | null | undefined, text: string): string {
    return isArtechexHost(host) ? artechexAssistantWording(text) : text;
}

export function hostOf(request: { headers: Headers }): string | null {
    return request.headers.get('host');
}
