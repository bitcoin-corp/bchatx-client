export interface HostClaim {
    provider: 'twitter';
    login: string;
    keys?: string[];
    role?: 'owner' | 'host';
    claimed_by?: string | null;
    claimed_at?: string | null;
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const cleanLogin = (v: unknown) => String(v ?? '').trim().replace(/^@/, '');
const KEY = /^0[23][0-9a-f]{64}$/;

export function hostClaimOf(metadata: unknown): HostClaim | null {
    const c = rec(rec(metadata).host_claim);
    const login = cleanLogin(c.login);
    if (c.provider !== 'twitter' || !/^[A-Za-z0-9_]{1,15}$/.test(login)) return null;
    const keys = Array.isArray(c.keys) ? (c.keys as unknown[]).filter((k): k is string => typeof k === 'string' && KEY.test(k.toLowerCase())).map((k) => k.toLowerCase()) : [];
    const role = c.role === 'host' ? 'host' : 'owner';
    return { provider: 'twitter', login, keys, role, claimed_by: typeof c.claimed_by === 'string' ? c.claimed_by : null, claimed_at: typeof c.claimed_at === 'string' ? c.claimed_at : null };
}

export function hostClaimPending(metadata: unknown): boolean {
    const c = hostClaimOf(metadata);
    return !!c && !c.claimed_by;
}

export function hostClaimOwnerPending(metadata: unknown): boolean {
    const c = hostClaimOf(metadata);
    return !!c && c.role !== 'host' && !c.claimed_by;
}

export function hostClaimOwner(metadata: unknown): string | null {
    const c = hostClaimOf(metadata);
    return c && c.role !== 'host' ? c.claimed_by ?? null : null;
}

export function mayClaimHost(claim: HostClaim | null, verifiedLogin: string | null | undefined, walletKeys: readonly string[] = []): boolean {
    if (!claim || claim.claimed_by) return false;
    const v = cleanLogin(verifiedLogin);
    if (v && v.toLowerCase() === claim.login.toLowerCase()) return true;
    const mine = walletKeys.map((k) => k.trim().toLowerCase());
    return (claim.keys ?? []).some((k) => mine.includes(k));
}

export function hostClaimRefusal(claim: HostClaim | null, verifiedLogin: string | null | undefined): string {
    if (!claim) return 'This room is not waiting for a host.';
    if (claim.claimed_by) return 'This room already has its host.';
    const what = claim.role === 'host' ? 'Hosting this Space is' : 'This room is';
    if (!cleanLogin(verifiedLogin)) return `${what} reserved for @${claim.login}. Sign in with X as @${claim.login}${claim.keys?.length ? ', or with their bWalletX,' : ''} to claim it.`;
    return `${what} reserved for @${claim.login}. You are signed in with X as @${cleanLogin(verifiedLogin)}.`;
}

export function claimedMetadata(metadata: unknown, handle: string, nowIso: string): Record<string, unknown> {
    const m = { ...rec(metadata) };
    const claim = hostClaimOf(m);
    const hosts = rec(m.space_hosts);
    const handles = Array.isArray(hosts.handles) ? (hosts.handles as unknown[]).filter((h): h is string => typeof h === 'string') : [];
    const h = handle.trim().replace(/^[@$]/, '').toLowerCase();
    m.space_hosts = { ...hosts, handles: handles.includes(h) ? handles : [...handles, h] };
    m.host_claim = { ...(claim ?? {}), claimed_by: h, claimed_at: nowIso };
    if (claim?.role === 'host') {
        const open = rec(m.open);
        const mods = Array.isArray(open.moderators) ? (open.moderators as unknown[]).filter((x): x is string => typeof x === 'string') : [];
        m.open = { ...open, moderators: mods.includes(h) ? mods : [...mods, h] };
        return m;
    }
    const open = rec(m.open);
    if (m.kind === 'open') m.open = { ...open, visibility: 'public' };
    return m;
}
