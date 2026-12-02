import { HANDLE_ALIASES, IMPERSONATION, RESERVED_HANDLES } from '@/lib/reserved-handles';

export const BRANDS = [
    'bwallet', 'bwalletx', 'bcorp', 'bitcoincorp', 'bchat', 'bchatx', 'bsignx', 'bgitx',
    'bmail', 'bmailx', 'b', 'kintsugi',
] as const;

export const STAFF_WORDS = [
    'support', 'help', 'helpdesk', 'official', 'team', 'staff', 'admin', 'security', 'verify',
    'wallet', 'service', 'care', 'desk', 'billing', 'refund', 'recovery',
] as const;

export const OFFICIAL_HANDLES: ReadonlySet<string> = new Set([
    'bcorp', 'b', 'bwalletx', 'bwallet', 'bchatx', 'bchat', 'bsignx', 'bgitx', 'bmail', 'bmailx',
    'kintsugi', 'bitcoincorp', 'boase', 'safetyteam',
]);

export const VERIFIED_AUTHORS: ReadonlySet<string> = new Set(['b', 'bcorp']);

const bare = (h: unknown) => (typeof h === 'string' ? h : '').trim().replace(/^[$@]/, '').toLowerCase();

export function foldLookalike(raw: unknown): string {
    return bare(raw)
        .replace(/[-_]/g, '')
        .replace(/0/g, 'o').replace(/[1i]/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/4/g, 'a')
        .replace(/rn/g, 'm').replace(/vv/g, 'w');
}

const FOLDED_BRANDS: readonly string[] = BRANDS.map(foldLookalike);
const FOLDED_STAFF: readonly string[] = STAFF_WORDS.map(foldLookalike);
const FOLDED_BRAND_SET: ReadonlySet<string> = new Set(FOLDED_BRANDS);

let protectedFolds: Map<string, string> | null = null;
function protectedMap(): Map<string, string> {
    if (protectedFolds) return protectedFolds;
    const m = new Map<string, string>();
    const aliasTargets = new Set(HANDLE_ALIASES.values());
    for (const name of [...RESERVED_HANDLES, ...BRANDS]) {
        const f = foldLookalike(name);
        if (!f || aliasTargets.has(f)) continue;
        if (!m.has(f)) m.set(f, name);
    }
    protectedFolds = m;
    return m;
}

export function isBrandStaffName(raw: unknown): boolean {
    const f = foldLookalike(raw);
    for (const brand of FOLDED_BRANDS) {
        for (const w of FOLDED_STAFF) {
            if (f === brand + w || f === w + brand) return true;
        }
    }
    return false;
}

export function lookalikeOf(raw: unknown): string | null {
    const h = bare(raw);
    if (!h) return null;
    if (isBrandStaffName(h)) return h;
    const target = protectedMap().get(foldLookalike(h));
    if (!target || target === h) return null;
    return target;
}

export function lookalikeRefusal(raw: unknown): string | null {
    return lookalikeOf(raw) ? 'That handle looks like an official bCorp name, so it is reserved.' : null;
}

export function isNotBcorpHandle(raw: unknown): boolean {
    const h = bare(raw);
    if (!h || OFFICIAL_HANDLES.has(h)) return false;
    if (isBrandStaffName(h)) return true;
    const target = lookalikeOf(h);
    if (!target) return false;
    const t = foldLookalike(target);
    return FOLDED_BRAND_SET.has(t) || (IMPERSONATION as readonly string[]).includes(target);
}

export const isVerifiedAuthor = (raw: unknown) => VERIFIED_AUTHORS.has(bare(raw));

const DISPLAY_STAFF: ReadonlySet<string> = new Set(FOLDED_STAFF);
const WORD_BRANDS: ReadonlySet<string> = new Set(FOLDED_BRANDS.filter((b) => b !== 'b'));

export function brandInDisplayName(name: unknown): boolean {
    const words = (typeof name === 'string' ? name : '').toLowerCase()
        .split(/[^a-z0-9_-]+/).map(foldLookalike).filter(Boolean);
    if (!words.length) return false;
    const whole = words.join('');
    if (FOLDED_BRAND_SET.has(whole) || isBrandStaffName(whole)) return true;
    let brand = -1;
    for (let i = 0; i < words.length; i++) {
        for (let n = 1; n <= 3 && i + n <= words.length; n++) {
            const span = words.slice(i, i + n).join('');
            if (isBrandStaffName(span)) return true;
            if (WORD_BRANDS.has(span) || (n > 1 && span === foldLookalike('bitcoincorporation'))) return true;
            if (span === 'b' && n === 1) brand = i;
        }
    }
    if (brand >= 0) {
        const near = [words[brand - 1], words[brand + 1]];
        if (near.some((w) => w && DISPLAY_STAFF.has(w))) return true;
    }
    return false;
}

export function displayNameRefusal(name: unknown, handle: unknown): string | null {
    if (OFFICIAL_HANDLES.has(bare(handle))) return null;
    return brandInDisplayName(name)
        ? 'That name uses a bCorp brand (bWalletX, bChatX, bCorp…). Only bCorp’s own accounts can use it.'
        : null;
}

export function safeDisplayName(name: string | null, handle: unknown): string | null {
    return name && displayNameRefusal(name, handle) ? null : name;
}

const SECRET_RE = /\b(seed\s*(phrase|words?)?|(12|twelve|24)[\s-]*(secret\s+)?words?|recovery\s*(phrase|words?|key|code)|secret\s*(phrase|words?|key)|mnemonic|private\s*keys?|wif|pass\s?words?|passcodes?|passphrases?)\b/i;
export function asksForSecrets(body: unknown): boolean {
    return typeof body === 'string' && SECRET_RE.test(body);
}

export const SECRET_BANNER = 'bChatX and bWalletX will never ask for your 12 words or password.';

export function messageSafety(author: unknown, body: unknown): { secretBanner: boolean; notBcorp: boolean; verified: boolean } {
    const official = OFFICIAL_HANDLES.has(bare(author));
    return {
        secretBanner: !official && asksForSecrets(body),
        notBcorp: isNotBcorpHandle(author),
        verified: isVerifiedAuthor(author),
    };
}

export function botNameRefusal(base: unknown, operator: unknown): string | null {
    const b = bare(base);
    if (!b || OFFICIAL_HANDLES.has(bare(operator))) return null;
    if (RESERVED_HANDLES.has(b) || FOLDED_BRAND_SET.has(foldLookalike(b)) || lookalikeOf(b)) return `@${b}.bot uses a reserved name. Only bCorp can run it.`;
    return null;
}

export function botHandleRefusal(bot: unknown, requester: unknown): string | null {
    const m = /^([a-z0-9_-]{1,40})\.bot$/.exec(bare(bot));
    return m ? botNameRefusal(m[1], requester) : null;
}

/** Handles whose room names are never flagged as look-alikes. Held by the bChatX server; empty in this client. */
export const ROOM_NAME_EXEMPT: ReadonlySet<string> = new Set<string>([]);
export function roomNameRefusal(name: unknown, handle: unknown): string | null {
    const h = bare(handle);
    if (OFFICIAL_HANDLES.has(h) || ROOM_NAME_EXEMPT.has(h)) return null;
    return brandInDisplayName(name)
        ? 'That room name uses a bCorp brand (bWalletX, bChatX, bCorp…). Only bCorp’s own accounts can use it.'
        : null;
}
