import { PublicKey, Signature, Utils } from '@bsv/sdk';

const OUTPOINT = /^[0-9a-f]{64}_\d{1,6}$/;

export type TokenRoomKind = 'bsv21' | 'coll';
export interface TokenRoomRef { kind: TokenRoomKind; id: string; key: string }

export function normOutpoint(s: string): string | null {
    const m = (s || '').trim().toLowerCase().match(/^([0-9a-f]{64})[._](\d{1,6})$/);
    return m ? `${m[1]}_${m[2]}` : null;
}

export function parseTokenRoomKey(key: string): TokenRoomRef | null {
    const i = (key || '').indexOf(':');
    if (i <= 0) return null;
    const kind = key.slice(0, i);
    if (kind !== 'bsv21' && kind !== 'coll') return null;
    const id = normOutpoint(key.slice(i + 1));
    return id && OUTPOINT.test(id) ? { kind, id, key: `${kind}:${id}` } : null;
}

export const isCollKey = (key: string) => parseTokenRoomKey(key)?.kind === 'coll';

export function defaultMinRaw(dec: number): string {
    const d = Number.isInteger(dec) && dec > 0 && dec <= 18 ? dec : 0;
    return (BigInt(10) ** BigInt(d)).toString();
}

export function toRaw(human: string | number, dec: number): string | null {
    const s = String(human ?? '').trim();
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const [whole, frac = ''] = s.split('.');
    if (frac.length > dec) return null;
    const raw = BigInt(whole + frac.padEnd(dec, '0'));
    return raw > BigInt(0) ? raw.toString() : null;
}

export function formatRaw(raw: string, dec: number): string {
    let n: bigint;
    try { n = BigInt(raw || '0'); } catch { return '0'; }
    if (dec <= 0) return n.toString();
    const s = n.toString().padStart(dec + 1, '0');
    const whole = s.slice(0, -dec);
    const frac = s.slice(-dec).replace(/0+$/, '');
    return frac ? `${whole}.${frac}` : whole;
}

export function atLeast(heldRaw: string, minRaw: string): boolean {
    try { return BigInt(heldRaw || '0') >= BigInt(minRaw || '1'); } catch { return false; }
}

export function holdLabel(gate: { key: string; symbol: string; dec: number; minAmountRaw: string }): string {
    const amount = formatRaw(gate.minAmountRaw || '1', isCollKey(gate.key) ? 0 : gate.dec);
    if (isCollKey(gate.key)) {
        return `Hold ${amount} ${amount === '1' ? 'item' : 'items'} from ${gate.symbol} to join`;
    }
    return `Hold ${amount} $${gate.symbol} to join`;
}

export type GateDecision = 'allow' | 'join' | 'revoke' | 'deny';
export function gateDecision(input: { isMember: boolean; heldRaw: string | null; minRaw: string; banned?: boolean }): GateDecision {
    const { isMember, heldRaw, minRaw } = input;
    if (input.banned) return isMember ? 'revoke' : 'deny';
    if (heldRaw === null) return isMember ? 'allow' : 'deny';
    const holds = atLeast(heldRaw, minRaw);
    if (holds) return isMember ? 'allow' : 'join';
    return isMember ? 'revoke' : 'deny';
}

export interface GateLike {
    key: string;
    kind?: string;
    symbol: string;
    dec: number;
    minAmountRaw: string;
}

export function gateRefusal(gate: GateLike, heldRaw: string | null, room?: { ticker: string; name: string | null; members: number }) {
    return {
        error: holdLabel(gate),
        token_gated: true,
        gate: {
            key: gate.key,
            symbol: gate.symbol,
            dec: gate.dec,
            min_raw: gate.minAmountRaw || '1',
            min: formatRaw(gate.minAmountRaw || '1', isCollKey(gate.key) ? 0 : gate.dec),
        },
        held_raw: heldRaw,
        ...(room ? { room } : {}),
    };
}

export interface RoomBanLike { member_handle: string | null; address: string | null }

const normBanHandle = (h: string | null | undefined) => (h || '').trim().replace(/^\$/, '').toLowerCase();

export function isBanned(bans: RoomBanLike[], handle: string, addresses: string[] = []): boolean {
    const me = normBanHandle(handle);
    const mine = new Set(addresses.map((a) => (a || '').trim()).filter(Boolean));
    return bans.some((b) =>
        (!!b.member_handle && !!me && normBanHandle(b.member_handle) === me)
        || (!!b.address && mine.has(b.address.trim())));
}

export function parseBanTarget(input: unknown): { handle: string } | { address: string } | null {
    const s = typeof input === 'string' ? input.trim() : '';
    if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(s)) return { address: s };
    const h = normBanHandle(s);
    return /^[\w.-]{1,64}$/.test(h) ? { handle: h } : null;
}

export function bannedRefusal(room?: { ticker: string; name: string | null; members: number }) {
    return { error: 'The room admin removed you from this room', token_gated: true, banned: true, ...(room ? { room } : {}) };
}

export const normPersonalName = (n: unknown) =>
    typeof n === 'string' ? n.trim().replace(/^\$/, '').toLowerCase() : '';

export function isVerifiedPersonalToken(link: { name: string; tokenId: string } | null | undefined, name: string, tokenId: string): boolean {
    if (!link) return false;
    const a = normOutpoint(link.tokenId);
    const b = normOutpoint(tokenId);
    return !!a && a === b && normPersonalName(link.name) === normPersonalName(name) && !!normPersonalName(name);
}

export const ADDRESS_PROOF_WINDOW_MS = 5 * 60_000;

export function addressProofMessage(handle: string, ts: number): string {
    return `bitcoinchat.online address proof: $${handle}: ${ts}`;
}

export type AddressProofCheck = { ok: true; address: string } | { ok: false; error: string };

export function verifyAddressProof(
    handle: string,
    message: string,
    proof: { pubkey_hex: string; signature: string },
    now = Date.now(),
): AddressProofCheck {
    const prefix = `bitcoinchat.online address proof: $${handle}: `;
    if (!message.startsWith(prefix)) return { ok: false, error: 'Proof message does not bind to this handle' };
    const ts = Number(message.slice(prefix.length));
    if (!Number.isFinite(ts) || Math.abs(now - ts) > ADDRESS_PROOF_WINDOW_MS) {
        return { ok: false, error: 'Proof timestamp out of window' };
    }
    try {
        const pub = PublicKey.fromString(String(proof.pubkey_hex || '').trim());
        const sig = Signature.fromDER(String(proof.signature || '').trim(), 'hex');
        if (!pub.verify(Utils.toArray(message, 'utf8'), sig)) return { ok: false, error: 'Signature does not verify' };
        return { ok: true, address: pub.toAddress() };
    } catch (e) {
        return { ok: false, error: `Bad proof: ${e instanceof Error ? e.message : String(e)}` };
    }
}
