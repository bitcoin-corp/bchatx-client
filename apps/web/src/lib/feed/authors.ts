import { Transaction } from '@bsv/sdk';
import { parseIdentity, type Identity } from './post';
import { cleanDisplayName } from '@/lib/person-name';

export const BAP_PREFIX = '1BAPSuaPnfGnSBM3GLV9yhxUdYe4vGbdMT';

export interface SocialName { provider: string; handle: string }

export interface AuthorFacts {
    bap?: (Identity & { bapId: string }) | null;
    social?: SocialName | null;
    displayName?: string | null;
    handle?: string | null;
    handleAvatar?: string | null;
}

const SOCIAL_ORDER = ['twitter', 'github', 'linkedin', 'discord', 'google', 'microsoft'];

export function pickSocial(links: { provider: string; handle: string | null | undefined }[]): SocialName | null {
    const ok = links
        .filter((l): l is SocialName => !!l.handle && !l.handle.includes('@') && SOCIAL_ORDER.includes(l.provider))
        .map((l) => ({ provider: l.provider, handle: l.handle.trim().slice(0, 40) }));
    ok.sort((a, b) => SOCIAL_ORDER.indexOf(a.provider) - SOCIAL_ORDER.indexOf(b.provider));
    return ok[0] ?? null;
}

export function preferXUsername(
    links: { provider: string; handle: string | null | undefined }[],
    xUsername: string | null | undefined,
): { provider: string; handle: string | null | undefined }[] {
    const x = xUsername?.trim().replace(/^@/, '');
    if (!x) return links;
    const cased = links.find((l) => l.provider === 'twitter' && l.handle?.toLowerCase() === x.toLowerCase())?.handle ?? x;
    return [{ provider: 'twitter', handle: cased }, ...links.filter((l) => l.provider !== 'twitter')];
}

export function socialLabel(s: SocialName): string {
    const p = s.provider === 'twitter' ? 'X' : s.provider === 'github' ? 'GitHub' : s.provider[0].toUpperCase() + s.provider.slice(1);
    return `${s.provider === 'twitter' || s.provider === 'github' ? '@' : ''}${s.handle} · ${p}`;
}

export function authorDisplayName(f: AuthorFacts, fallback: string): string {
    if (f.handle?.trim()) return cleanDisplayName(f.displayName, f.handle) || f.handle.trim();
    return f.bap?.name?.trim() || f.social?.handle?.trim() || fallback;
}

export function authorAvatar(f: AuthorFacts, fallback: string | null): string | null {
    const ok = (u: string | null | undefined) => (u && /^https:\/\//i.test(u) ? u : null);
    return f.handle?.trim() ? ok(f.handleAvatar) || ok(f.bap?.avatar) || fallback : ok(f.bap?.avatar) || ok(f.handleAvatar) || fallback;
}

export function bapAliasFromTx(rawHex: string, idKey: string): Identity | null {
    let tx: Transaction;
    try { tx = Transaction.fromHex(rawHex); } catch { return null; }
    for (const o of tx.outputs) {
        const parts = pushes(o.lockingScript.toBinary());
        const i = parts.indexOf(BAP_PREFIX);
        if (i < 0 || parts[i + 1] !== 'ALIAS' || parts[i + 2] !== idKey || !parts[i + 3]) continue;
        const id = parseIdentity(parts[i + 3]);
        if (id.name || id.avatar) return id;
    }
    return null;
}

function pushes(b: number[]): string[] {
    const out: string[] = [];
    const dec = new TextDecoder();
    for (let i = 0; i < b.length;) {
        const op = b[i++];
        let n = 0;
        if (op >= 1 && op <= 75) n = op;
        else if (op === 76) { n = b[i]; i += 1; }
        else if (op === 77) { n = b[i] | (b[i + 1] << 8); i += 2; }
        else if (op === 78) { n = (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; i += 4; }
        else continue;
        if (i + n > b.length) break;
        out.push(dec.decode(Uint8Array.from(b.slice(i, i + n))));
        i += n;
    }
    return out;
}
