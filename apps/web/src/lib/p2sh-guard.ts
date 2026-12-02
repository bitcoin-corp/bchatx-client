import { Transaction, Utils } from '@bsv/sdk';

export const P2SH_REFUSAL_MESSAGE =
    "This is an old-style (P2SH) address. It isn't safe on BSV, so funds sent there could be taken by anyone. Ask the room owner for a new treasury.";

export class P2shRefusedError extends Error {
    readonly code = 'P2SH_REFUSED';
    constructor(message = P2SH_REFUSAL_MESSAGE) {
        super(message);
        this.name = 'P2shRefusedError';
    }
}

const P2SH_VERSIONS = new Set([0x05, 0xc4]);
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function isP2shAddress(addr: unknown): boolean {
    if (typeof addr !== 'string') return false;
    const s = addr.trim();
    if (s.length < 26 || s.length > 36 || !BASE58.test(s)) return false;
    try {
        const { prefix, data } = Utils.fromBase58Check(s);
        const p = prefix as number[];
        const d = data as number[];
        return Array.isArray(p) && p.length === 1 && P2SH_VERSIONS.has(p[0]) && Array.isArray(d) && d.length === 20;
    } catch {
        return false;
    }
}

export function isP2shScript(hex: unknown): boolean {
    return typeof hex === 'string' && /^a914[0-9a-f]{40}87$/i.test(hex.trim());
}

export function assertNotP2shAddress(addr: unknown): void {
    if (isP2shAddress(addr)) throw new P2shRefusedError();
}

export function assertNotP2shScript(hex: unknown): void {
    if (isP2shScript(hex)) throw new P2shRefusedError();
}

export function p2shOutputIndexes(rawHex: string): number[] {
    const tx = Transaction.fromHex(rawHex.trim());
    const out: number[] = [];
    tx.outputs.forEach((o, i) => { if (isP2shScript(o.lockingScript.toHex())) out.push(i); });
    return out;
}

export function isTreasuryRetired(t: { address?: string | null; retired?: boolean | null } | null | undefined): boolean {
    if (!t) return false;
    return t.retired === true || isP2shAddress(t.address);
}

export const RETIRED_TREASURY_NOTICE =
    'Retired (old-style P2SH address, not safe on BSV). Ask the room owner for a new treasury.';

export interface TreasuryView {
    retired: boolean;
    notice: string | null;
    targetLabel: string | null;
    target: string | null;
    wocUrl: string | null;
    showFund: boolean;
    showSpend: boolean;
}

export function treasuryView(t: {
    address?: string | null;
    script_hash_hex?: string | null;
    redeem_script_hex?: string | null;
    retired?: boolean | null;
} | null | undefined): TreasuryView {
    const established = !!(t && (t.address || t.script_hash_hex || t.redeem_script_hex));
    if (t && isTreasuryRetired(t)) {
        return { retired: true, notice: RETIRED_TREASURY_NOTICE, targetLabel: null, target: null, wocUrl: null, showFund: false, showSpend: established };
    }
    if (t?.address) {
        return {
            retired: false, notice: null, targetLabel: 'Fund this address', target: t.address,
            wocUrl: `https://whatsonchain.com/address/${t.address}`, showFund: true, showSpend: true,
        };
    }
    if (t?.script_hash_hex) {
        return {
            retired: false, notice: null, targetLabel: 'Treasury script hash (bare multisig)', target: t.script_hash_hex,
            wocUrl: `https://whatsonchain.com/script/${t.script_hash_hex}`, showFund: !!t.redeem_script_hex, showSpend: true,
        };
    }
    return { retired: false, notice: null, targetLabel: null, target: null, wocUrl: null, showFund: false, showSpend: established };
}
