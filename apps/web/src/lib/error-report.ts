export const ASK_B_STORAGE_KEY = 'bchatx.askb.prefill';
export const ASK_B_PATH = '/b';

const REDACTED = '[removed]';

const SEED_RUN = /\b(?:[a-z]{3,8}[\s,]+){11,}[a-z]{3,8}\b/g;
const WIF = /\b(?:[KL][1-9A-HJ-NP-Za-km-z]{51}|5[HJK][1-9A-HJ-NP-Za-km-z]{49})\b/g;
const XKEY = /\b[xt](?:prv|pub)[1-9A-HJ-NP-Za-km-z]{100,112}\b/g;
const HEX_KEY = /\b(?:0[23])?[0-9a-fA-F]{64}\b/g;
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER = /\b(?:bearer|token|apikey|api_key|secret|password|passphrase|pwd)\s*[:=]\s*\S+/gi;
const LONG_SECRET = /\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}\b/g;
const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const BALANCE = /(?:\$\s?\d[\d,]*(?:\.\d+)?)|(?:\b\d[\d,]*(?:\.\d+)?\s?(?:bsv|sats?|satoshis|btc|usd)\b)/gi;

export function redactError(text: unknown): string {
    let s = typeof text === 'string' ? text : text instanceof Error ? text.message : String(text ?? '');
    s = s.slice(0, 2000);
    for (const re of [JWT, XKEY, WIF, HEX_KEY, LONG_SECRET, BEARER, SEED_RUN, EMAIL, BALANCE]) s = s.replace(re, REDACTED);
    return s.trim();
}

export interface AskBContext {
    path?: string;
    version?: string;
    signedIn?: boolean;
}

export function appVersion(): string {
    return (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || 'dev';
}

export function askBMessage(error: unknown, ctx: AskBContext = {}): string {
    const lines = [`I got this error on bChatX:`, `"${redactError(error)}"`, ''];
    if (ctx.path) lines.push(`Page: ${ctx.path.split('?')[0].slice(0, 200)}`);
    lines.push(`Build: ${ctx.version || appVersion()}`);
    if (ctx.signedIn !== undefined) lines.push(`Signed in: ${ctx.signedIn ? 'yes' : 'no'}`);
    lines.push('', 'What does it mean and what should I do?');
    return lines.join('\n');
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const session = (): Store | null => {
    try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
};

export function storeAskBPrefill(message: string, store: Store | null = session()): void {
    try { store?.setItem(ASK_B_STORAGE_KEY, JSON.stringify({ message, at: Date.now() })); } catch {  }
}

export function takeAskBPrefill(store: Store | null = session(), now = Date.now()): string | null {
    try {
        const raw = store?.getItem(ASK_B_STORAGE_KEY);
        if (!raw) return null;
        store?.removeItem(ASK_B_STORAGE_KEY);
        const v = JSON.parse(raw) as { message?: unknown; at?: unknown };
        if (typeof v.message !== 'string' || typeof v.at !== 'number' || now - v.at > 10 * 60_000) return null;
        return v.message.slice(0, 4000);
    } catch { return null; }
}
