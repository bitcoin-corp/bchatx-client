import type { WalletInterface } from '@bsv/sdk';
import type { FoldedSignIn, PairedWallet, ResumedPairing } from '@bwalletx/connect';
import { bootReturnHash, clearBootReturn } from '@/lib/bwx-return';

const STORE = 'bchat.feed.phonepair.v1';
const CALL_TIMEOUT_MS = 120_000;
const IDLE_CLOSE_MS = 15_000;

export interface StoredPhonePairing { c: string; r: string; s: string; k: string; sent: number; lastSeen: number; pairedAt: number }

export function parseStoredPairing(raw: string | null): StoredPhonePairing | null {
    if (!raw) return null;
    try {
        const p = JSON.parse(raw) as Partial<StoredPhonePairing>;
        if (typeof p.c !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(p.c)) return null;
        if (typeof p.r !== 'string' || !/^[a-z0-9.-]+(:\d+)?$/i.test(p.r)) return null;
        if (typeof p.s !== 'string' || !/^[0-9a-f]{64}$/i.test(p.s)) return null;
        if (typeof p.k !== 'string' || !/^0[23][0-9a-f]{64}$/i.test(p.k)) return null;
        const n = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 ? (x as number) : null);
        const sent = n(p.sent), lastSeen = n(p.lastSeen), pairedAt = n(p.pairedAt);
        if (sent === null || lastSeen === null || pairedAt === null) return null;
        return { c: p.c, r: p.r, s: p.s, k: p.k, sent, lastSeen, pairedAt };
    } catch { return null; }
}

export function storedPhonePairing(): StoredPhonePairing | null {
    try { return parseStoredPairing(localStorage.getItem(STORE)); } catch { return null; }
}

function upgradeStored() {
    try {
        const raw = localStorage.getItem(STORE);
        if (!raw || !parseStoredPairing(raw)) return;
        const p = JSON.parse(raw) as Record<string, unknown>;
        if (p.v !== 1) localStorage.setItem(STORE, JSON.stringify({ ...p, v: 1 }));
    } catch {  }
}

export function forgetPhonePairing() {
    dropShared();
    try { localStorage.removeItem(STORE); } catch {  }
}

export interface PageLifecycle {
    visible(): boolean;
    onVisible(cb: () => void): () => void;
    onHidden(cb: () => void): () => void;
}
const browserLifecycle: PageLifecycle = {
    visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
    onVisible: (cb) => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
        const vis = () => { if (document.visibilityState !== 'hidden') cb(); };
        const evs = ['pageshow', 'online', 'focus', 'hashchange'] as const;
        document.addEventListener('visibilitychange', vis);
        for (const e of evs) window.addEventListener(e, cb);
        return () => {
            document.removeEventListener('visibilitychange', vis);
            for (const e of evs) window.removeEventListener(e, cb);
        };
    },
    onHidden: (cb) => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
        const vis = () => { if (document.visibilityState === 'hidden') cb(); };
        document.addEventListener('visibilitychange', vis);
        window.addEventListener('pagehide', cb);
        return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', cb); };
    },
};

export const PHONE_UNREACHABLE = 'Could not reach the bWalletX pairing service. Check your connection.';
export const PHONE_NO_ANSWER =
    'No answer from bWalletX. Open bWalletX (unlocked), approve the request, then come back to this page. '
    + 'If nothing is waiting in bWalletX, try again; if it still fails, pair again from Sign in.';

export class PhoneNotPairedError extends Error {
    constructor(message = 'Pair bChat with bWalletX on your phone first.') { super(message); this.name = 'PhoneNotPairedError'; }
}

type Shared = { wallet: PairedWallet; c: string; s: string; timeoutMs: number; inflight: number };
let shared: Shared | null = null;
let creating: Promise<Shared> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function dropShared() {
    clearTimeout(idleTimer);
    const s = shared;
    shared = null;
    try { s?.wallet.close(); } catch {  }
}

function scheduleIdle(s: Shared) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (shared === s && s.inflight === 0) { try { s.wallet.close(); } catch {  } } }, IDLE_CLOSE_MS);
}

function wakeFor(page: PageLifecycle): (fn: () => void) => () => void {
    return (fn) => {
        let wasHidden = false;
        const offHidden = page.onHidden(() => { wasHidden = true; });
        const offVisible = page.onVisible(() => {
            if (wasHidden) {
                wasHidden = false;
                if (shared && shared.inflight > 0) { try { shared.wallet.close(); } catch {  } }
            }
            fn();
        });
        return () => { offHidden(); offVisible(); };
    };
}

function adopt(wallet: PairedWallet, timeoutMs = CALL_TIMEOUT_MS) {
    const p = storedPhonePairing();
    if (!p) return;
    if (shared?.wallet !== wallet) dropShared();
    shared = { wallet, c: p.c, s: p.s, timeoutMs, inflight: 0 };
    scheduleIdle(shared);
}

async function sharedWallet(timeoutMs: number, page?: PageLifecycle): Promise<Shared> {
    const p = storedPhonePairing();
    if (!p) { dropShared(); throw new PhoneNotPairedError(); }
    if (shared && (shared.c !== p.c || shared.s !== p.s)) dropShared();
    if (shared && (shared.timeoutMs === timeoutMs || shared.inflight > 0)) return shared;
    if (creating) {
        const s = await creating.catch(() => null);
        if (s && s === shared && (s.timeoutMs === timeoutMs || s.inflight > 0)) return s;
    }
    if (shared) dropShared();
    const mine = (async (): Promise<Shared> => {
        upgradeStored();
        const { restorePairing } = await import('@bwalletx/connect');
        const w = await restorePairing({ storageKey: STORE, callTimeoutMs: timeoutMs, onWake: wakeFor(page ?? browserLifecycle) });
        if (!w) throw new PhoneNotPairedError();
        const s: Shared = { wallet: w, c: p.c, s: p.s, timeoutMs, inflight: 0 };
        shared = s;
        return s;
    })();
    creating = mine;
    try { return await mine; } finally { if (creating === mine) creating = null; }
}

function mapError(e: unknown): unknown {
    const err = e as { message?: unknown; code?: unknown } | null;
    const msg = typeof err?.message === 'string' ? err.message : '';
    if (/disconnected this site|pairing was removed/i.test(msg)) {
        dropShared();
        return new PhoneNotPairedError('Your phone disconnected bChat. Pair again to post with it.');
    }
    if (err?.code === 'NO_ANSWER') return Object.assign(new Error(PHONE_NO_ANSWER), { code: 'NO_ANSWER' });
    return e;
}

async function callPhone(method: string, args: unknown, timeoutMs: number, page?: PageLifecycle): Promise<unknown> {
    const s = await sharedWallet(timeoutMs, page);
    s.inflight++;
    clearTimeout(idleTimer);
    try {
        const fn = (s.wallet as unknown as Record<string, (a: unknown) => Promise<unknown>>)[method];
        return await fn(args ?? {});
    } catch (e) {
        throw mapError(e);
    } finally {
        s.inflight--;
        if (s.inflight === 0 && shared === s) scheduleIdle(s);
    }
}

export function phoneWallet(page?: PageLifecycle): WalletInterface {
    return new Proxy({}, {
        get: (_t, method) => {
            if (typeof method !== 'string' || method === 'then' || method === 'toJSON') return undefined;
            return (args: unknown) => callPhone(method, args, CALL_TIMEOUT_MS, page);
        },
    }) as WalletInterface;
}

export async function phoneRequest(
    action: `bitsign.${string}` | `twetch.${string}`, params: unknown, opts: { timeoutMs?: number; page?: PageLifecycle } = {},
): Promise<unknown> {
    if (!action.startsWith('bitsign.') && !action.startsWith('twetch.')) throw new Error('phoneRequest is for bitsign.* / twetch.* actions only');
    return callPhone(action, params ?? {}, opts.timeoutMs ?? CALL_TIMEOUT_MS, opts.page);
}

export interface PairingHandle {
    link: string;
    done: Promise<void>;
    paired: Promise<{ signedIn?: FoldedSignIn }>;
    cancel: () => void;
}

export interface PhonePairingOptions {
    page?: PageLifecycle;
    returnTo?: string;
    login?: { nonce: string; expiresAt: string };
    returnWaitMs?: number;
}

export async function startPhonePairing(onCode: (code: string) => void, opts: PhonePairingOptions = {}): Promise<PairingHandle> {
    const { pairBwalletX } = await import('@bwalletx/connect');
    const ctl = new AbortController();
    let gotLink!: (l: string) => void;
    const linkShown = new Promise<string>((r) => { gotLink = r; });
    const pairing = pairBwalletX({
        onLink: (l) => gotLink(l),
        onCode,
        storageKey: STORE,
        signal: ctl.signal,
        callTimeoutMs: CALL_TIMEOUT_MS,
        onWake: wakeFor(opts.page ?? browserLifecycle),
        readHash: bootReturnHash,
        replaceUrl: clearBootReturn,
        ...(opts.returnTo && { returnTo: opts.returnTo }),
        ...(opts.login && { login: opts.login }),
        ...(opts.returnWaitMs !== undefined && { returnWaitMs: opts.returnWaitMs }),
    }).then((w) => { adopt(w); return w; });
    const link = await Promise.race([
        linkShown,
        pairing.then(() => { throw new Error(PHONE_UNREACHABLE); }),
    ]).catch((e) => { ctl.abort(); throw e; });
    const done = pairing.then(() => undefined);
    done.catch(() => {});
    const paired = pairing.then((w) => ({ signedIn: w.signedIn }));
    paired.catch(() => {});
    return { link, done, paired, cancel: () => ctl.abort() };
}

export async function resumePhoneReturn(hash = bootReturnHash()): Promise<ResumedPairing | null> {
    if (!hash) return null;
    const { resumeReturnedPairing } = await import('@bwalletx/connect');
    const r = await resumeReturnedPairing({
        hash,
        href: typeof location !== 'undefined' ? location.href : '',
        replaceUrl: clearBootReturn,
        storageKey: STORE,
        callTimeoutMs: CALL_TIMEOUT_MS,
        onWake: wakeFor(browserLifecycle),
    });
    if (r) adopt(r.wallet);
    return r;
}
