export const WAITING_LIMIT = 3;

const CLOSED_STATUSES = new Set(['closed', 'deleted', 'archived', 'dissolved', 'removed']);

export function roomIsClosed(status: string | null | undefined): boolean {
    return CLOSED_STATUSES.has(String(status || '').trim().toLowerCase());
}

const HANDLE = /^[a-z0-9][a-z0-9_-]{1,29}$/;
const clean = (h: unknown): string => String(h ?? '').trim().replace(/^\$/, '').toLowerCase();

export interface DoorMemberRow {
    member_handle?: string | null;
    claimed_at?: string | null;
    left_at?: string | null;
}

export function waitingHandles(rows: readonly DoorMemberRow[], creator: string | null | undefined): string[] {
    const owner = clean(creator);
    const out: string[] = [];
    for (const r of rows) {
        if (r.left_at || r.claimed_at) continue;
        const h = clean(r.member_handle);
        if (!h || !HANDLE.test(h) || h === owner || out.includes(h)) continue;
        out.push(h);
        if (out.length === WAITING_LIMIT) break;
    }
    return out;
}

export function doorInviteToken(q: Record<string, string | string[] | undefined> | URLSearchParams | null | undefined): string | null {
    if (!q) return null;
    const get = (k: string): string => {
        if (q instanceof URLSearchParams) return q.get(k) || '';
        const v = q[k];
        return (Array.isArray(v) ? v[0] : v) || '';
    };
    const t = (get('invite') || get('t') || get('gh')).trim();
    return /^[A-Za-z0-9_-]{6,128}$/.test(t) ? t : null;
}

export function doorPassQuery(q: Record<string, string | string[] | undefined> | URLSearchParams | null | undefined): URLSearchParams {
    const out = new URLSearchParams();
    if (!q) return out;
    const entries: Array<[string, string]> = q instanceof URLSearchParams
        ? [...q.entries()]
        : Object.entries(q).flatMap(([k, v]) => (Array.isArray(v) ? v.slice(0, 1) : v == null ? [] : [v]).map((x): [string, string] => [k, String(x)]));
    for (const [k, v] of entries) {
        if (k === 'room' || !/^[a-z_]{1,16}$/i.test(k) || v.length > 512) continue;
        if (k === 't' && !out.has('invite')) { out.set('invite', v); continue; }
        if (!out.has(k)) out.set(k, v);
    }
    return out;
}

export function doorEnterHref(ticker: string, pass?: URLSearchParams | null): string {
    const q = new URLSearchParams({ room: ticker });
    for (const [k, v] of pass ?? []) if (!q.has(k)) q.set(k, v);
    return `/chat?${q.toString()}`;
}

export function doorSelfHref(ticker: string, pass?: URLSearchParams | null): string {
    const qs = pass ? pass.toString() : '';
    return `/r/${encodeURIComponent(ticker)}${qs ? `?${qs}` : ''}`;
}

export function doorWelcomeHref(ticker: string, pass?: URLSearchParams | null): string {
    return `/welcome?returnTo=${encodeURIComponent(doorSelfHref(ticker, pass))}`;
}

export interface PrivateDoorFacts {
    ticker: string;
    name: string | null;
    open: boolean;
    waiting_for: string[];
    waiting_signin?: string[];
    invited: boolean;
}

export type DoorViewer =
    | { kind: 'signed_out' }
    | { kind: 'member'; handle: string }
    | { kind: 'not_member'; handle: string };

export interface DoorCopy {
    badge: string;
    waiting: string | null;
    line: string;
    primary: string | null;
    invitedHint: string;
}

export const INVITED_HINT = 'Were you invited? Open the link from your invitation email.';

const list = (hs: readonly string[]): string => {
    const named = hs.map((h) => `$${h}`);
    if (named.length <= 1) return named.join('');
    return `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
};

export function claimableHandles(f: Pick<PrivateDoorFacts, 'waiting_for' | 'waiting_signin'>): string[] {
    const signin = new Set(f.waiting_signin ?? []);
    return f.waiting_for.filter((h) => !signin.has(h));
}

export function waitingLine(f: Pick<PrivateDoorFacts, 'waiting_for' | 'waiting_signin'>): string | null {
    if (!f.waiting_for.length) return null;
    const claim = claimableHandles(f);
    const who = f.waiting_for.length === 1 ? `$${f.waiting_for[0]}` : list(f.waiting_for);
    if (claim.length === 0) {
        return f.waiting_for.length === 1
            ? `This room is waiting for ${who}. Are you ${who}? Sign in to open it.`
            : `This room is waiting for ${who}. Is one of them you? Sign in to open it.`;
    }
    if (claim.length === f.waiting_for.length) return `This room is waiting for ${who}. Claim your handle to open it.`;
    return `This room is waiting for ${who}. Sign in to open it, or claim ${list(claim)} if that handle is new to you.`;
}

export function privateDoorCopy(f: PrivateDoorFacts, viewer: DoorViewer): DoorCopy {
    const badge = f.open ? 'Open room · sign in to join' : 'Private room · by invitation';
    const waiting = waitingLine(f);
    if (viewer.kind === 'member') {
        return { badge, waiting: null, line: `You're a member, signed in as $${viewer.handle}.`, primary: 'Open this room', invitedHint: '' };
    }
    if (viewer.kind === 'not_member') {
        if (f.open) {
            return { badge, waiting, line: `You're signed in as $${viewer.handle}. Anyone signed in may join this room.`, primary: 'Open and join', invitedHint: '' };
        }
        if (f.invited) {
            return { badge, waiting, line: `You're signed in as $${viewer.handle}. Open your invitation to join this room.`, primary: 'Accept the invitation', invitedHint: '' };
        }
        return {
            badge, waiting,
            line: `You're signed in as $${viewer.handle}, but this room is invitation-only. Ask the owner to add you.`,
            primary: null,
            invitedHint: INVITED_HINT,
        };
    }
    return {
        badge, waiting,
        line: f.invited
            ? 'You have an invitation to this room. Sign in to accept it.'
            : f.open ? 'Sign in with bWalletX to join.' : 'Only people the owner invited can open it. Sign in to check.',
        primary: 'Sign in to open this room',
        invitedHint: f.invited ? '' : INVITED_HINT,
    };
}

export function roomFromReturnTo(returnTo: string | null | undefined): { ticker: string; invite: string | null } | null {
    const back = String(returnTo || '').trim();
    if (!back.startsWith('/') || back.startsWith('//')) return null;
    let u: URL;
    try { u = new URL(back, 'https://x.invalid'); } catch { return null; }
    let raw: string | null = null;
    if (u.pathname === '/chat' || u.pathname === '/chat/') raw = u.searchParams.get('room');
    else {
        const m = /^\/(?:room|r)\/([^/]+)\/?$/.exec(u.pathname);
        raw = m ? decodeURIComponent(m[1]) : null;
    }
    const ticker = String(raw || '').trim().replace(/^\$/, '');
    if (!/^[A-Za-z0-9_-]{1,96}$/.test(ticker)) return null;
    return { ticker, invite: doorInviteToken(u.searchParams) };
}

export function welcomeRoomHeading(ticker: string, name?: string | null): string {
    const n = String(name || '').trim();
    return n && n.toUpperCase() !== ticker.toUpperCase() && n.toUpperCase() !== `$${ticker.toUpperCase()}`
        ? `Sign in to open ${n}`
        : `Sign in to open $${ticker}`;
}

export function isPhoneUserAgent(ua: string | null | undefined): boolean {
    const s = String(ua || '');
    return /iPhone|iPod|iPad|Android|Mobile|FBAN|FBAV|Instagram|Twitter for (iPhone|Android)/i.test(s);
}

export function inviteReason(state: string | null | undefined): string | null {
    switch (state) {
        case 'expired': return 'This invite link has expired.';
        case 'revoked': return 'This invite link was turned off by whoever made it.';
        case 'used_up': return 'This invite link has been used as many times as it allowed.';
        default: return null;
    }
}

export function signedOutRoomDoor(pathname: string, search: string): string | null {
    const p = (pathname || '').replace(/\/+$/, '');
    let raw: string | null = null;
    const q = new URLSearchParams(search || '');
    if (p === '/chat') raw = q.get('room');
    else {
        const m = /^\/room\/([^/]+)$/.exec(p);
        if (m) { try { raw = decodeURIComponent(m[1]); } catch { raw = null; } }
    }
    const ticker = String(raw || '').trim().replace(/^\$/, '');
    if (!/^[A-Za-z0-9_-]{1,96}$/.test(ticker) || ticker.toLowerCase() === 'new') return null;
    return doorSelfHref(ticker, doorPassQuery(q));
}
