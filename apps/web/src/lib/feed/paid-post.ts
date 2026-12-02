import type { Transaction } from '@bsv/sdk';
import { decodeScript, isTxid, LOCKED_MIME, MAX_LOCKED_ENVELOPE_BYTES } from './script';
import { FEED_APP } from './sources';
import { parsePayment, TIP_MIN_SATS, usdToSats } from './tip';

export { LOCKED_MIME };
export const LOCKED_FILENAME = 'locked.bin';
export const PAID_MIN_CENTS = 1;
export const PAID_MAX_CENTS = 10_000;
export const PAID_DEFAULT_CENTS = 20;
export const MAX_TEASER_CHARS = 280;
export const MAX_LOCKED_BYTES = MAX_LOCKED_ENVELOPE_BYTES;
export const QUOTE_TTL_MS = 10 * 60_000;

export const flagOn = (v: string | undefined): boolean => v === '1' || v === 'true';
export const paidPostsEnabled = (): boolean => flagOn(process.env.NEXT_PUBLIC_PAID_POSTS);
export const paidPostsServerEnabled = (): boolean => flagOn(process.env.PAID_POSTS);

export const PAID_HOUSE_PCT_DEFAULT = 0;

export function validatePriceCents(c: unknown): string | null {
    if (typeof c !== 'number' || !Number.isInteger(c)) return 'Pick a price in whole cents.';
    if (c < PAID_MIN_CENTS) return 'The lowest price is 1¢.';
    if (c > PAID_MAX_CENTS) return 'The highest price is $100.';
    return null;
}

export const fmtCents = (c: number): string => (c < 100 ? `${c}¢` : `$${(c / 100).toFixed(2)}`);
export const fmtUsdCents = (c: number): string => `$${(c / 100).toFixed(2)}`;

export function parseUsdToCents(raw: string): number | null {
    const s = raw.trim().replace(/^\$/, '');
    const cents = /^(\d+)\s*[c¢]$/i.exec(s);
    if (cents) return Number(cents[1]);
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    return Math.round(Number(s) * 100);
}

export function priceSats(cents: number, rate: number | null): number | null {
    const s = usdToSats(cents / 100, rate);
    return s == null ? null : Math.max(TIP_MIN_SATS, s);
}

export const STORED_PRICE_TOLERANCE = 0.1;
export function unlockMinSats(storedCents: number, rate: number | null, quoteSats: number): number | null {
    const now = priceSats(storedCents, rate);
    if (now == null) return null;
    return Math.max(quoteSats, Math.floor(now * (1 - STORED_PRICE_TOLERANCE)));
}

export type LockedMedia = { mime: string; b64: string; filename?: string };
export type LockedBody = { v: 1; text: string; media: LockedMedia[] };

const MAGIC = [0x42, 0x43, 0x58, 0x50];
const VERSION = 1;
const subtle = () => {
    const s = globalThis.crypto?.subtle;
    if (!s) throw new Error('This browser cannot encrypt (no WebCrypto).');
    return s;
};
const u8 = (a: ArrayLike<number> | ArrayBuffer) => new Uint8Array(a as ArrayLike<number>);

export function toB64(bytes: ArrayLike<number>): string {
    let s = '';
    const b = u8(bytes);
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(s);
}
export function fromB64(b64: string): Uint8Array {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
}

export function newPostKey(): string {
    return toB64(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

export const isPostKey = (k: unknown): k is string => {
    if (typeof k !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(k)) return false;
    try { return fromB64(k).length === 32; } catch { return false; }
};

const importKey = (keyB64: string) => {
    if (!isPostKey(keyB64)) throw new Error('Not a post key.');
    return subtle().importKey('raw', fromB64(keyB64) as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
};

export async function sealLocked(body: LockedBody, keyB64: string): Promise<number[]> {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const pt = new TextEncoder().encode(JSON.stringify(body));
    const ct = u8(await subtle().encrypt({ name: 'AES-GCM', iv }, await importKey(keyB64), pt));
    const out = [...MAGIC, VERSION, ...iv, ...ct];
    if (out.length > MAX_LOCKED_BYTES) throw new Error('Too much in the locked part. Remove some media.');
    return out;
}

export class LockedOpenError extends Error {}

export async function openLocked(envelope: ArrayLike<number>, keyB64: string): Promise<LockedBody> {
    const e = u8(envelope);
    if (e.length < 4 + 1 + 12 + 16 || MAGIC.some((m, i) => e[i] !== m) || e[4] !== VERSION) throw new LockedOpenError('Not a locked post.');
    let pt: Uint8Array;
    try {
        pt = u8(await subtle().decrypt({ name: 'AES-GCM', iv: e.subarray(5, 17) }, await importKey(keyB64), e.subarray(17)));
    } catch {
        throw new LockedOpenError('That key does not open this post.');
    }
    const body = JSON.parse(new TextDecoder().decode(pt)) as LockedBody;
    if (body?.v !== 1 || typeof body.text !== 'string' || !Array.isArray(body.media)) throw new LockedOpenError('Unreadable locked post.');
    return body;
}

export type LockedPost = { priceCents: number; envelope: number[]; address: string; teaser: string };

export function lockedPostOf(tx: Pick<Transaction, 'outputs'>): LockedPost | null {
    for (const o of tx.outputs) {
        const d = decodeScript(o.lockingScript);
        if (!d || d.MAP.app !== FEED_APP || d.MAP.type !== 'post' || d.MAP.locked !== '1') continue;
        const cents = Number(d.MAP.price_cents);
        const parts = d.B.filter((b) => b.mime === LOCKED_MIME);
        if (validatePriceCents(cents) || parts.length !== 1 || !d.aip) return null;
        const t = d.B.find((b) => /^text\//i.test(b.mime));
        const teaser = t ? new TextDecoder().decode(u8(t.content)) : '';
        return { priceCents: cents, envelope: parts[0].content, address: d.aip.address, teaser };
    }
    return null;
}

export type UnlockCheck = { post: string; authorTo: string; minSats: number; buyer: readonly string[] };
export type UnlockVerdict = { ok: true; amount: number; from: string | null } | { ok: false; error: string };

export function verifyUnlockPayment(tx: Pick<Transaction, 'outputs'>, c: UnlockCheck): UnlockVerdict {
    if (!isTxid(c.post)) return { ok: false, error: 'Not a post id.' };
    const p = parsePayment(tx);
    if (!p) return { ok: false, error: 'That transaction is not a payment.' };
    if (p.kind !== 'tip') return { ok: false, error: 'That payment is not an unlock.' };
    if (p.target !== c.post.toLowerCase()) return { ok: false, error: 'That payment is for a different post.' };
    if (!p.valid) return { ok: false, error: 'The payment output does not match the amount.' };
    if (p.payTo !== c.authorTo) return { ok: false, error: 'That payment did not go to the author.' };
    if (p.amount < c.minSats) return { ok: false, error: 'That payment is less than the price.' };
    if (!p.from) return { ok: false, error: 'That payment is not signed, so it cannot be matched to you.' };
    if (p.from === c.authorTo) return { ok: false, error: 'Authors cannot unlock their own post.' };
    if (!c.buyer.includes(p.from)) return { ok: false, error: 'That payment was not made by your wallet.' };
    return { ok: true, amount: p.amount, from: p.from };
}

export type Quote = { post: string; handle: string; sats: number; cents: number; exp: number; payTo?: string };

const hmac = async (secret: string, msg: string) => {
    const k = await subtle().importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return toB64(u8(await subtle().sign('HMAC', k, new TextEncoder().encode(msg))));
};
const quoteMsg = (q: Quote) => `bchatx-unlock-quote:v1:${q.post}:${q.handle}:${q.sats}:${q.cents}:${q.exp}${q.payTo ? `:pay=${q.payTo}` : ''}`;

export async function signQuote(q: Quote, secret: string): Promise<string> {
    return `${q.sats}.${q.cents}.${q.exp}.${await hmac(secret, quoteMsg(q))}`;
}

export async function readQuote(token: unknown, post: string, handle: string, secret: string, now = Date.now(), payTo?: string): Promise<Quote | null> {
    if (typeof token !== 'string' || !secret) return null;
    const m = /^(\d{1,12})\.(\d{1,6})\.(\d{13})\.([A-Za-z0-9+/=]{44})$/.exec(token);
    if (!m) return null;
    const q: Quote = { post: post.toLowerCase(), handle, sats: Number(m[1]), cents: Number(m[2]), exp: Number(m[3]), ...(payTo ? { payTo } : {}) };
    if (q.exp < now) return null;
    const want = await hmac(secret, quoteMsg(q));
    let diff = want.length ^ m[4].length;
    for (let i = 0; i < Math.min(want.length, m[4].length); i++) diff |= want.charCodeAt(i) ^ m[4].charCodeAt(i);
    return diff === 0 ? q : null;
}
