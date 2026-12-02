import { hostClaimOwnerPending } from '@/lib/space-host-claim';
import { isArtechexRoom } from '@/lib/artechex-rooms';
import { publicRecordingFlag, type PublicRecordingFlag } from '@/lib/space-recording-rules';
import { alwaysOpenHostName } from '@/lib/space-always-open-rules';
import { roomCoverOf } from '@/lib/space-cover-rules';
import { episodePath, namedSpacePath, spaceHomeHost } from '@/lib/space-invite-rules';

export interface DirRoom {
    id: string;
    ticker: string;
    name: string | null;
    metadata: Record<string, unknown> | null;
    created_by_handle?: string | null;
}

export interface DirSpace {
    id: string;
    room_id: string;
    title: string | null;
    host_handle: string;
    status: 'live' | 'ended';
    started_at: string;
    ended_at: string | null;
}

export interface PublicSpaceCard {
    ticker: string;
    room_name: string;
    title: string;
    host: string;
    host_avatar: string | null;
    gated: boolean;
    entry_line: string | null;
    speakers: number;
    listeners: number;
    started_at: string;
    ended_at: string | null;
    page_url: string | null;
    listen_url: string;
    host_name: string | null;
    cover: string | null;
    stage: { handle: string; avatar: string | null }[];
    always_open?: boolean;
    recording?: PublicRecordingFlag;
}

export const STAGE_FACES = 5;

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export function gateOf(room: Pick<DirRoom, 'metadata'>): { symbol?: string } | null {
    const g = rec(rec(room.metadata).tokenGate);
    return typeof g.key === 'string' && g.key ? (g as { symbol?: string }) : null;
}

export function roomListable(room: Pick<DirRoom, 'metadata'>): boolean {
    if (isArtechexRoom(room.metadata)) return false;
    const meta = rec(room.metadata);
    const kind = meta.kind;
    if (kind === 'deal' || kind === 'dm' || kind === 'direct') return false;
    if (hostClaimOwnerPending(meta)) return false;
    if (kind === 'open') {
        const open = rec(meta.open);
        return open.visibility === 'public' && !open.closed_at;
    }
    if (gateOf(room)) return true;
    const p = rec(meta.policy);
    return p.discoverable === true && p.join_mode !== 'closed';
}

export function roomLabel(room: Pick<DirRoom, 'name' | 'ticker'>): string {
    const n = (room.name || '').trim();
    if (!n || n.toUpperCase() === room.ticker.toUpperCase() || n.toUpperCase() === `$${room.ticker.toUpperCase()}`) return `$${room.ticker}`;
    return n;
}

export function cardOf(input: {
    space: DirSpace;
    room: DirRoom;
    speakers: number;
    listeners: number;
    slug: string | null;
    avatar: string | null;
    entryLine: string | null;
    hostName?: string | null;
    cover?: string | null;
    stage?: { handle: string; avatar: string | null }[];
}): PublicSpaceCard {
    const { space, room } = input;
    const roomName = roomLabel(room);
    const page = space.status === 'live' ? namedSpacePath(room.ticker) : input.slug ? episodePath(room.ticker, input.slug) : null;
    return {
        ticker: room.ticker,
        room_name: roomName,
        title: space.title?.trim() || roomName,
        host: space.host_handle,
        host_avatar: input.avatar,
        gated: !!gateOf(room),
        entry_line: input.entryLine,
        speakers: input.speakers,
        listeners: input.listeners,
        started_at: space.started_at,
        ended_at: space.ended_at,
        page_url: page,
        listen_url: page || `/room/${encodeURIComponent(room.ticker)}`,
        host_name: input.hostName ?? null,
        cover: input.cover ?? null,
        stage: (input.stage ?? []).slice(0, STAGE_FACES),
    };
}

export function stageOf(host: string, handles: readonly string[], avatars: Map<string, string>): { handle: string; avatar: string | null }[] {
    const seen = new Set<string>();
    const out: { handle: string; avatar: string | null }[] = [];
    for (const h of [host, ...handles]) {
        const k = h.toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        out.push({ handle: k, avatar: avatars.get(k) ?? null });
        if (out.length >= STAGE_FACES) break;
    }
    return out;
}

export function buildDirectory(input: {
    spaces: DirSpace[];
    rooms: DirRoom[];
    presence: Map<string, { speakers: number; listeners: number }>;
    slugs: Map<string, string>;
    avatars: Map<string, string>;
    entryLines?: Map<string, string>;
    recentLimit?: number;
    hostNames?: Map<string, string>;
    covers?: Map<string, string>;
    stages?: Map<string, string[]>;
    alwaysOpenRooms?: DirRoom[];
    now?: string;
    recordings?: Map<string, string | null>;
}): { live: PublicSpaceCard[]; recent: PublicSpaceCard[] } {
    const openIds = new Set((input.alwaysOpenRooms ?? []).filter(roomListable).map((r) => r.id));
    const rooms = new Map(input.rooms.map((r) => [r.id, r]));
    const live: PublicSpaceCard[] = [];
    const recent: PublicSpaceCard[] = [];
    for (const s of input.spaces) {
        const room = rooms.get(s.room_id);
        if (!room || !roomListable(room)) continue;
        const p = input.presence.get(s.id) || { speakers: 0, listeners: 0 };
        const card = cardOf({
            space: s, room, speakers: p.speakers, listeners: p.listeners,
            slug: input.slugs.get(s.id) ?? null,
            avatar: input.avatars.get(s.host_handle.toLowerCase()) ?? null,
            entryLine: input.entryLines?.get(room.id) ?? null,
            hostName: input.hostNames?.get(s.host_handle.toLowerCase()) ?? null,
            cover: input.covers?.get(s.id) ?? null,
            stage: stageOf(s.host_handle, input.stages?.get(s.id) ?? [], input.avatars),
        });
        if (s.status === 'live' && input.recordings?.has(s.id)) {
            card.recording = publicRecordingFlag({ started_at: input.recordings.get(s.id) ?? null });
        }
        if (s.status === 'live' && openIds.has(room.id)) {
            live.push(alwaysOpenCard(card, room, input.avatars));
            openIds.delete(room.id);
        } else if (s.status === 'live') {
            if (p.speakers + p.listeners > 0) live.push(card);
        } else if (card.page_url) {
            recent.push({ ...card, speakers: 0, listeners: 0, stage: card.stage.slice(0, 1) });
        }
    }
    for (const room of input.alwaysOpenRooms ?? []) {
        if (!openIds.has(room.id)) continue;
        const host = spaceHomeHost(room) ?? '';
        const space: DirSpace = { id: `open:${room.id}`, room_id: room.id, title: null, host_handle: host, status: 'live', started_at: input.now ?? new Date(0).toISOString(), ended_at: null };
        const card = cardOf({ space, room, speakers: 0, listeners: 0, slug: null, avatar: input.avatars.get(host) ?? null, entryLine: input.entryLines?.get(room.id) ?? null, cover: roomCoverOf(room.metadata, room.ticker) });
        live.push(alwaysOpenCard(card, room, input.avatars));
    }
    live.sort((a, b) => Number(!!b.always_open) - Number(!!a.always_open) || b.speakers + b.listeners - (a.speakers + a.listeners) || b.started_at.localeCompare(a.started_at));
    recent.sort((a, b) => (b.ended_at || b.started_at).localeCompare(a.ended_at || a.started_at));
    return { live, recent: recent.slice(0, input.recentLimit ?? 12) };
}

export function alwaysOpenCard(card: PublicSpaceCard, room: DirRoom, avatars: Map<string, string>): PublicSpaceCard {
    const host = spaceHomeHost(room) ?? card.host;
    return {
        ...card,
        host,
        host_avatar: avatars.get(host.toLowerCase()) ?? card.host_avatar,
        host_name: alwaysOpenHostName(card.room_name, room.ticker),
        title: card.room_name,
        always_open: true,
    };
}
