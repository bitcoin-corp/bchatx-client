import { formatRaw } from '@/lib/token-room-rules';
import { canonicalShareOrigin } from './room-share-links';

export const INVITE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const INVITE_CODE_LENGTH = 10;

export function inviteCodeFrom(bytes: Uint8Array): string {
    let out = '';
    for (let i = 0; i < INVITE_CODE_LENGTH; i++) out += INVITE_ALPHABET[(bytes[i] ?? 0) % INVITE_ALPHABET.length];
    return out;
}

export function isInviteCode(s: unknown): s is string {
    return typeof s === 'string' && s.length === INVITE_CODE_LENGTH && [...s].every((c) => INVITE_ALPHABET.includes(c));
}

export function canCreateSpaceInvite(f: { isAdmin: boolean; isLiveHost: boolean }): boolean {
    return f.isAdmin || f.isLiveHost;
}

export function canManageInvite(f: { target: 'space' | 'room'; isAdmin: boolean; isSpaceHost: boolean; isCreator: boolean }): boolean {
    if (f.isAdmin) return true;
    if (f.target === 'space') return f.isSpaceHost;
    return f.isCreator;
}

export function spaceSlugFrom(spaceId: string, sha256: (s: string) => Uint8Array, attempt = 0): string {
    return inviteCodeFrom(sha256(`bwx-space-page:${spaceId.toLowerCase()}:${attempt}`));
}
export const isSpaceSlug = isInviteCode;

export function namedSpacePath(ticker: string): string {
    return `/s/${encodeURIComponent(ticker.trim().replace(/^\$/, '').toLowerCase())}`;
}

export function episodePath(ticker: string, slug: string): string {
    return `${namedSpacePath(ticker)}/${encodeURIComponent(slug)}`;
}

export function spacePathFor(v: { ticker: string; slug: string; live: boolean; publicRoom: boolean }): string {
    if (!v.publicRoom) return `/s/${encodeURIComponent(v.slug)}`;
    return v.live ? namedSpacePath(v.ticker) : episodePath(v.ticker, v.slug);
}

export function spaceHomeHost(room: { created_by_handle?: string | null; metadata?: unknown }): string | null {
    const clean = (h: unknown) => {
        if (typeof h !== 'string') return null;
        const v = h.trim().replace(/^[$@]/, '').toLowerCase();
        return /^[a-z0-9_.-]{1,64}$/.test(v) ? v : null;
    };
    const meta = room.metadata && typeof room.metadata === 'object' ? (room.metadata as { space_host?: unknown; host_claim?: { claimed_by?: unknown; role?: unknown } }) : null;
    if (meta?.host_claim && typeof meta.host_claim === 'object' && meta.host_claim.role !== 'host') return clean(meta.host_claim.claimed_by) ?? clean(meta.space_host);
    return clean(meta?.space_host) ?? clean(room.created_by_handle);
}

export function isSpaceName(s: unknown): s is string {
    return typeof s === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(s);
}

export function tickerShadowsSlug(ticker: string): boolean {
    return isSpaceSlug(ticker.toLowerCase());
}

export const EXPIRY_OPTIONS = { '1h': 3_600_000, '24h': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000, never: null } as const;
export type ExpiryOption = keyof typeof EXPIRY_OPTIONS;
export const DEFAULT_EXPIRY: ExpiryOption = '7d';
export const MAX_USES_LIMIT = 100_000;

export interface InviteOptions {
    expiresIn: ExpiryOption;
    maxUses: number | null;
}

export function parseInviteOptions(body: unknown): { ok: true; value: InviteOptions } | { ok: false; error: string } {
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const raw = b.expires_in ?? DEFAULT_EXPIRY;
    if (typeof raw !== 'string' || !(raw in EXPIRY_OPTIONS)) return { ok: false, error: 'expires_in must be one of 1h, 24h, 7d, 30d, never' };
    let maxUses: number | null = null;
    if (b.max_uses != null && b.max_uses !== '') {
        const n = Number(b.max_uses);
        if (!Number.isInteger(n) || n < 1 || n > MAX_USES_LIMIT) return { ok: false, error: `max_uses must be a whole number from 1 to ${MAX_USES_LIMIT}` };
        maxUses = n;
    }
    return { ok: true, value: { expiresIn: raw as ExpiryOption, maxUses } };
}

export function expiresAtFor(opt: ExpiryOption, now: number): string | null {
    const ms = EXPIRY_OPTIONS[opt];
    return ms == null ? null : new Date(now + ms).toISOString();
}

export type InviteState = 'ok' | 'revoked' | 'expired' | 'used_up';

export function inviteStateOf(
    row: { revoked_at: string | null; expires_at: string | null; max_uses: number | null; uses: number },
    now: number,
    alreadyCounted = false,
): InviteState {
    if (row.revoked_at) return 'revoked';
    if (row.expires_at && Date.parse(row.expires_at) <= now) return 'expired';
    if (!alreadyCounted && row.max_uses != null && row.uses >= row.max_uses) return 'used_up';
    return 'ok';
}

export function isUnfurler(ua: string | null | undefined): boolean {
    if (!ua) return true;
    return /bot|crawl|spider|preview|facebookexternalhit|slack|discord|telegram|whatsapp|linkedin|embedly|skype|vkshare|pinterest|redditbot|mastodon|bluesky|iframely|curl|wget|python-requests|headless/i.test(ua);
}

export function isRoomTicker(s: unknown): s is string {
    return typeof s === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(s);
}

export interface GateFacts {
    key: string;
    kind?: string;
    symbol: string;
    dec: number;
    minAmountRaw: string;
    entry?: 'hold' | 'burn';
    ticketRaw?: string;
}

export type Entry =
    | { kind: 'free'; line: 'Free entry' }
    | { kind: 'members'; line: string }
    | {
          kind: 'token';
          symbol: string;
          amount: string;
          mode: 'hold' | 'burn';
          usd: number | null;
          line: string;
      };

export function requiredRaw(g: GateFacts): string {
    return (g.entry === 'burn' ? g.ticketRaw || g.minAmountRaw : g.minAmountRaw) || '1';
}

const isColl = (g: GateFacts) => g.kind === 'coll' || g.key.startsWith('coll:');

export function formatUsd(usd: number): string {
    if (usd >= 100) return `$${Math.round(usd).toLocaleString('en-US')}`;
    if (usd >= 1) return `$${usd.toFixed(2)}`;
    if (usd >= 0.01) return `$${usd.toFixed(2)}`;
    return '<$0.01';
}

export function entryOf(input: { gate: GateFacts | null; joinMode: 'closed' | 'token' | 'open'; usd: number | null }): Entry {
    const g = input.gate;
    if (!g || !g.key) {
        if (input.joinMode === 'open') return { kind: 'free', line: 'Free entry' };
        return { kind: 'members', line: 'Members only' };
    }
    const coll = isColl(g);
    const amount = formatRaw(requiredRaw(g), coll ? 0 : g.dec);
    const what = coll ? `${amount} ${g.symbol} ${amount === '1' ? 'item' : 'items'}` : `${amount} $${g.symbol}`;
    const usd = input.usd != null && Number.isFinite(input.usd) && input.usd > 0 ? input.usd : null;
    const mode = g.entry === 'burn' ? 'burn' : 'hold';
    const verb = mode === 'burn' ? 'Entry' : 'Hold';
    const line = usd != null ? `${verb}: ${what} ≈ ${formatUsd(usd)}` : `${verb}: ${what}`;
    return { kind: 'token', symbol: g.symbol, amount, mode, usd, line };
}

export function priceFromListings(
    listings: ReadonlyArray<{ amt: string; price: string | number; spend?: string | null }>,
    needRaw: string,
    bsvUsd: number | null,
): number | null {
    if (!bsvUsd || !(bsvUsd > 0)) return null;
    let best: number | null = null;
    for (const l of listings) {
        if (l.spend) continue;
        const amt = Number(l.amt);
        const price = Number(l.price);
        if (!(amt > 0) || !(price > 0)) continue;
        const perUnit = price / amt;
        if (best == null || perUnit < best) best = perUnit;
    }
    const need = Number(needRaw);
    if (best == null || !(need > 0)) return null;
    return (best * need * bsvUsd) / 1e8;
}

export type SpaceStatus =
    | { state: 'live'; startedAt: string; line: 'LIVE' }
    | { state: 'ended'; line: 'This space has ended' }
    | { state: 'idle'; line: 'Not live right now' };

export function statusOf(input: {
    inviteSpaceId: string | null;
    live: { id: string; started_at: string } | null;
}): SpaceStatus {
    if (input.live && (!input.inviteSpaceId || input.inviteSpaceId === input.live.id)) {
        return { state: 'live', startedAt: input.live.started_at, line: 'LIVE' };
    }
    if (input.inviteSpaceId) return { state: 'ended', line: 'This space has ended' };
    return { state: 'idle', line: 'Not live right now' };
}

export function inviteBase(env: { SPACE_INVITE_BASE_URL?: string; NEXT_PUBLIC_APP_URL?: string }): string {
    void env.NEXT_PUBLIC_APP_URL;
    return canonicalShareOrigin(env.SPACE_INVITE_BASE_URL || 'https://www.bchatx.com');
}

export const appSpaceLink = (slug: string) => `bwalletx://space/${slug}`;
export const appInviteLink = (code: string) => `bwalletx://invite/${code}`;
export const appRoomLink = (ticker: string, opts?: { buy?: boolean }) => `bwalletx://room/${encodeURIComponent(ticker)}${opts?.buy ? '?buy=1' : ''}`;
