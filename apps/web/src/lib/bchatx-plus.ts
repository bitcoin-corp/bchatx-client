export const PLUS_USD_PER_DAY = 0.01;
export const PLUS_GRACE_DAYS = 3;
export const PLUS_MAX_DAYS_PER_PAYMENT = 366;
export const PLUS_REF_PREFIX = 'bchatx-plus:';

const DAY_MS = 86_400_000;

export function plusPriceUsd(env: string | undefined | null): number {
    const n = Number(env);
    return Number.isFinite(n) && n > 0 && n <= 10 ? n : PLUS_USD_PER_DAY;
}

export type PerkState = 'live' | 'coming';
export interface PlusPerk { key: string; title: string; detail: string; state: PerkState }

export const PLUS_PERKS: readonly PlusPerk[] = [
    { key: 'support', title: 'Support bChatX', detail: 'Plus pays for running bChatX: no ads, no data sales.', state: 'live' },
    { key: 'status', title: 'Plus on your account', detail: 'Settings shows Plus as active and the day you are paid through.', state: 'live' },
    { key: 'badge', title: 'Plus badge', detail: 'A small gold Plus mark next to your name on your bChatX posts and your profile.', state: 'live' },
    { key: 'free-actions', title: 'Free posts and likes', detail: 'A daily allowance of posts and likes with no per-action fee.', state: 'coming' },
    { key: 'long-posts', title: 'Longer posts', detail: 'Write up to 10,000 characters in a post, instead of 2,000.', state: 'live' },
    { key: 'reply-priority', title: 'Replies shown higher', detail: 'Your replies show above others in threads.', state: 'live' },
];

export interface CreditedPayment { txid: string; at: number; days: number }

export function paidThrough(payments: readonly CreditedPayment[]): number | null {
    const sorted = [...payments].filter((p) => p.days > 0 && Number.isFinite(p.at)).sort((a, b) => a.at - b.at);
    let cursor: number | null = null;
    for (const p of sorted) {
        const base: number = cursor === null ? p.at : Math.max(cursor, p.at);
        cursor = base + p.days * DAY_MS;
    }
    return cursor;
}

export type PlusState = 'none' | 'active' | 'grace' | 'lapsed';

export interface PlusStatus {
    state: PlusState;
    paidThrough: string | null;
    graceUntil: string | null;
    entitled: boolean;
}

export function plusStatus(payments: readonly CreditedPayment[], now: number, graceDays = PLUS_GRACE_DAYS): PlusStatus {
    const through = paidThrough(payments);
    if (through === null) return { state: 'none', paidThrough: null, graceUntil: null, entitled: false };
    const graceEnd = through + graceDays * DAY_MS;
    const state: PlusState = now < through ? 'active' : now < graceEnd ? 'grace' : 'lapsed';
    return {
        state,
        paidThrough: new Date(through).toISOString(),
        graceUntil: new Date(graceEnd).toISOString(),
        entitled: state === 'active' || state === 'grace',
    };
}

export interface SubscribeLinkInput {
    base: string;
    reference: string;
    usdPerDay: number;
    returnUrl?: string;
}

export function subscribeLink({ base, reference, usdPerDay, returnUrl }: SubscribeLinkInput): string {
    const q = new URLSearchParams();
    const app = base === 'bwalletx:' || base === 'bwalletx://';
    q.set(app ? 'service' : 'subscribe', 'bchat');
    q.set('plan', 'plus');
    q.set('usd', String(usdPerDay));
    q.set('period', 'day');
    q.set('ref', reference);
    if (returnUrl) q.set('return', returnUrl);
    return app ? `bwalletx://subscribe?${q}` : `${base.replace(/\/+$/, '')}/m/settings?${q}`;
}

export function manageLink(base: string): string {
    return `${base.replace(/\/+$/, '')}/m/settings?screen=pots`;
}

export function isStoreClient(userAgent: string | null | undefined, edition?: string | null): boolean {
    return /\bbWalletStore\b/i.test(String(userAgent || '')) || String(edition || '').toLowerCase() === 'store';
}

export const STORE_BANNED = /\$\s?\d|\d\s?¢|\bcents?\b|\bper day\b|\/day\b|\bsubscribe with\b|\bprice\b|\bUSD\b/i;

export function storeSafe(text: string): boolean {
    return !STORE_BANNED.test(text);
}

export function plusCopy(store: boolean, usdPerDay = PLUS_USD_PER_DAY): { headline: string; priceLine: string | null; cta: string | null; note: string } {
    if (store) {
        return {
            headline: 'bChatX Plus',
            priceLine: null,
            cta: null,
            note: 'Plus is not available in this app.',
        };
    }
    const cents = Math.round(usdPerDay * 100 * 100) / 100;
    return {
        headline: 'bChatX Plus',
        priceLine: `${cents}¢ a day ($${(usdPerDay * 365).toFixed(2)} a year), paid from a bWalletX pot. Pause or cancel any time in the wallet.`,
        cta: 'Subscribe with bWalletX',
        note: 'The pot balance is the most it can ever take. bChatX never holds your keys or your money.',
    };
}

export function plusWithSupport(paid: PlusStatus, viaSupport: boolean): { status: PlusStatus; supporterPlus: boolean } {
    if (paid.entitled || !viaSupport) return { status: paid, supporterPlus: false };
    return { status: { ...paid, state: 'active', entitled: true }, supporterPlus: true };
}
