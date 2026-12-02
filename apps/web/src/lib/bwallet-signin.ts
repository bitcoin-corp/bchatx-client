import type { WalletInterface, WalletProtocol } from '@bsv/sdk';

export const BWALLETX_RDNS = 'com.bwalletx.extension';
export const BWALLETX_EXTENSION_URL = 'https://bwalletx.com/extension';
export const BWALLETX_WEB_URL = 'https://web.bwalletx.com';

export async function discoverBwalletxExtension(ms = 1500): Promise<WalletInterface | null> {
    if (typeof window === 'undefined') return null;
    return new Promise((resolve) => {
        let done = false;
        const on = (e: Event) => {
            const d = (e as CustomEvent).detail as { info?: { rdns?: string }; wallet?: WalletInterface } | undefined;
            if (d?.info?.rdns === BWALLETX_RDNS && d.wallet && !done) {
                done = true;
                window.removeEventListener('brc100:announceWallet', on);
                resolve(d.wallet);
            }
        };
        window.addEventListener('brc100:announceWallet', on);
        window.dispatchEvent(new Event('brc100:requestWallet'));
        setTimeout(() => {
            if (done) return;
            done = true;
            window.removeEventListener('brc100:announceWallet', on);
            resolve(null);
        }, ms);
    });
}

export const DISCOVER_MS = 300;

let lastPrewarm = 0;
export function prewarmBwalletx(): void {
    if (typeof window === 'undefined') return;
    const now = Date.now();
    if (now - lastPrewarm < 20_000) return;
    lastPrewarm = now;
    void discoverBwalletxExtension(DISCOVER_MS)
        .then((w) => (w ? w.isAuthenticated({}) : null))
        .catch(() => {  });
}

export function insufficientFundsMessage(why: string): string {
    const n = /(\d[\d,]*)\s+more\s+satoshis?/i.exec(why)?.[1]?.replace(/,/g, '');
    const about = n ? ` (about ${Number(n).toLocaleString('en-GB')} sats)` : '';
    return `Your wallet has no coins to pay the small network fee it needs for this${about}. Add a few pence to it and try again.`;
}

export class WalletRefusedError extends Error {
    constructor(reason: string) {
        const why = reason.trim() || 'no reason given';
        super(/cancel|denied|declin|reject|user closed/i.test(why) ? 'You cancelled the signature in your wallet.'
            : /insufficient funds/i.test(why) ? insufficientFundsMessage(why)
            : `Your wallet refused to sign: ${why}`);
        this.name = 'WalletRefusedError';
    }
}

export class WalletNotSetUpError extends Error {
    constructor(public readonly reason: 'no-wallet' | 'locked') {
        super(reason === 'locked' ? 'bWalletX is locked. Unlock it to continue.' : 'Set up bWalletX to continue.');
        this.name = 'WalletNotSetUpError';
    }
}

export class WalletSetupUnfinishedError extends Error {
    constructor(public readonly reason: 'closed' | 'timeout') {
        super("Setup wasn't finished.");
        this.name = 'WalletSetupUnfinishedError';
    }
}

export function setupUnfinishedReason(e: unknown): 'closed' | 'timeout' | null {
    const o = (e ?? {}) as { code?: unknown; message?: unknown };
    const t = `${String(o.code ?? '')} ${typeof o.message === 'string' ? o.message : String(e ?? '')}`;
    if (/ERR_WALLET_SETUP_CLOSED/.test(t)) return 'closed';
    if (/ERR_WALLET_SETUP_TIMEOUT/.test(t)) return 'timeout';
    return null;
}

export function classifyWalletError(e: unknown): unknown {
    const unfinished = setupUnfinishedReason(e);
    if (unfinished) return new WalletSetupUnfinishedError(unfinished);
    if (isNoWalletError(e)) return new WalletNotSetUpError('no-wallet');
    return e;
}

export function isNoWalletError(e: unknown): boolean {
    const m = e instanceof Error ? e.message : String(e ?? '');
    return /no wallet exists|create (a )?wallet first|wallet not available/i.test(m);
}

export async function walletIsReady(wallet: WalletInterface): Promise<boolean> {
    try {
        const r = (await wallet.isAuthenticated({})) as { authenticated?: boolean } | undefined;
        return r?.authenticated === true;
    } catch {
        return false;
    }
}

export function watchWalletReady(wallet: WalletInterface, intervalMs = 1500): { ready: Promise<void>; kick: () => void; stop: () => void } {
    let stopped = false;
    let checking = false;
    let done!: () => void;
    const ready = new Promise<void>((r) => { done = r; });
    const check = async () => {
        if (stopped || checking) return;
        checking = true;
        const ok = await walletIsReady(wallet);
        checking = false;
        if (ok && !stopped) { stopped = true; clearInterval(timer); done(); }
    };
    const timer = setInterval(() => { void check(); }, intervalMs);
    return { ready, kick: () => { void check(); }, stop: () => { stopped = true; clearInterval(timer); } };
}

export class SignInStoppedError extends Error {
    constructor(public readonly reason: 'unknown-key' | 'slow-key') {
        super(reason === 'unknown-key' ? 'That wallet has not signed in on this browser before.' : 'The wallet did not answer in time.');
        this.name = 'SignInStoppedError';
    }
}

export interface ExistingAccountOffer {
    handle: string;
    via: string | null;
    reason: string;
}

export interface BwalletSignInResult {
    token?: string;
    handle?: string | null;
    provisional_handle?: boolean;
    linked?: boolean;
    needs_handle?: boolean;
    claim_token?: string;
    existing_account?: ExistingAccountOffer;
    ok?: boolean;
}

type Bsm = { address: string; pubkey: string; signature: string };
type BsmSigner = (wallet: WalletInterface, message: string) => Promise<Bsm | undefined>;

const BOUND_KEY = 'bitsign.bwallet.bound';
function readBound(): string[] {
    try { const v = JSON.parse(globalThis.localStorage?.getItem(BOUND_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function identityKnownHere(identityKey: string): boolean { return readBound().includes(identityKey); }
export function rememberIdentity(identityKey: string): void {
    try {
        const list = [identityKey, ...readBound().filter((k) => k !== identityKey)].slice(0, 8);
        globalThis.localStorage?.setItem(BOUND_KEY, JSON.stringify(list));
    } catch {  }
}

export async function signInWithBwallet(
    wallet: WalletInterface,
    opts: {
        intent?: 'sign-in';
        onPhase?: (p: 'connecting' | 'unlock' | 'signing' | 'verifying') => void;
        unlockTimeoutMs?: number;
        knownKeyOnly?: boolean;
        identityKeyTimeoutMs?: number;
        signBsm?: BsmSigner;
        folded?: FoldedProof;
        identityKey?: string;
        fetchImpl?: typeof fetch;
    } = {},
): Promise<BwalletSignInResult> {
    const doFetch = opts.fetchImpl ?? fetch;
    let knownKey = opts.identityKey && /^0[23][0-9a-f]{64}$/i.test(opts.identityKey) ? opts.identityKey.toLowerCase() : undefined;
    if (opts.folded) {
        opts.onPhase?.('verifying');
        try {
            return await verifyBwalletProof(opts.folded, opts.intent, doFetch);
        } catch (e) {
            if (!isChallengeExpired(e)) throw e;
            knownKey ??= opts.folded.identityKey.toLowerCase();
        }
    }
    const signBsm = opts.signBsm;
    opts.onPhase?.('connecting');
    const unlocked = await Promise.resolve().then(() => wallet.isAuthenticated({})).then((r) => (r as { authenticated?: boolean } | undefined)?.authenticated !== false, () => true);
    if (!unlocked) opts.onPhase?.('unlock');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waited = unlocked ? true : await Promise.race([
        wallet.waitForAuthentication({}).then(() => true, (e) => {
            const c = classifyWalletError(e);
            if (c !== e) throw c;
            return true;
        }),
        new Promise<boolean>((r) => { timer = setTimeout(() => r(unlocked), opts.unlockTimeoutMs ?? 90_000); }),
    ]);
    clearTimeout(timer);
    if (!waited) throw new WalletNotSetUpError('locked');
    if (!unlocked) opts.onPhase?.('connecting');
    let identityKey: string;
    let keyTimer: ReturnType<typeof setTimeout> | undefined;
    try {
        const asked = knownKey ? Promise.resolve({ publicKey: knownKey }) : wallet.getPublicKey({ identityKey: true });
        ({ publicKey: identityKey } = opts.identityKeyTimeoutMs
            ? await Promise.race([asked, new Promise<never>((_, no) => { keyTimer = setTimeout(() => no(new SignInStoppedError('slow-key')), opts.identityKeyTimeoutMs); })])
            : await asked);
    } catch (e) {
        if (e instanceof SignInStoppedError) throw e;
        throw classifyWalletError(e);
    } finally {
        clearTimeout(keyTimer);
    }
    if (opts.knownKeyOnly && !identityKnownHere(identityKey)) throw new SignInStoppedError('unknown-key');
    const wantBsm = !!signBsm && !identityKnownHere(identityKey);

    const cres = await doFetch('/api/bitsign/auth/bwallet/challenge', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identity_key: identityKey }),
    });
    const challenge = await cres.json().catch(() => ({}));
    if (!cres.ok) throw new Error(challenge.error || 'Could not start sign-in');

    opts.onPhase?.('signing');
    let signature: number[];
    try {
        ({ signature } = await wallet.createSignature({
            protocolID: challenge.protocol_id as WalletProtocol,
            keyID: challenge.key_id,
            counterparty: 'anyone',
            data: Array.from(new TextEncoder().encode(challenge.message)),
        }));
    } catch (e) {
        throw new WalletRefusedError(e instanceof Error ? e.message : String(e ?? ''));
    }
    const bsm: Bsm | undefined = wantBsm && signBsm ? await signBsm(wallet, challenge.message).catch(() => undefined) : undefined;

    opts.onPhase?.('verifying');
    const vres = await doFetch('/api/bitsign/auth/bwallet/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            identity_key: identityKey,
            nonce: challenge.nonce,
            expires_at: challenge.expires_at,
            signature,
            ...(bsm ? { bsm } : {}),
            ...(opts.intent ? { intent: opts.intent } : {}),
        }),
    });
    const out = await vres.json().catch(() => ({}));
    if (!vres.ok) throw new Error(out.error || 'That signature was not accepted');
    if ((typeof out.token === 'string' && out.token) || out.linked === true) rememberIdentity(identityKey);
    return out as BwalletSignInResult;
}

export interface FoldedProof { identityKey: string; signature: number[]; nonce: string; expires_at: string }

export class ChallengeExpiredError extends Error {
    readonly code = 'CHALLENGE_EXPIRED';
    constructor(message: string) { super(message); this.name = 'ChallengeExpiredError'; }
}
export const isChallengeExpired = (e: unknown) => (e as { code?: unknown } | null)?.code === 'CHALLENGE_EXPIRED';

export async function verifyBwalletProof(p: FoldedProof, intent?: 'sign-in', fetchImpl: typeof fetch = fetch): Promise<BwalletSignInResult> {
    const vres = await fetchImpl('/api/bitsign/auth/bwallet/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            identity_key: p.identityKey,
            nonce: p.nonce,
            expires_at: p.expires_at,
            signature: p.signature,
            ...(intent ? { intent } : {}),
        }),
    });
    const out = await vres.json().catch(() => ({}));
    if (!vres.ok) {
        const msg = out.error || 'That signature was not accepted';
        throw out.code === 'challenge_expired' ? new ChallengeExpiredError(msg) : new Error(msg);
    }
    if ((typeof out.token === 'string' && out.token) || out.linked === true) rememberIdentity(p.identityKey);
    return out as BwalletSignInResult;
}

export async function foldedChallenge(origin: string, fetchImpl: typeof fetch = fetch): Promise<{ nonce: string; expires_at: string } | null> {
    try {
        const r = await fetchImpl('/api/bitsign/auth/bwallet/challenge', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ fold: true }),
        });
        if (!r.ok) return null;
        const c = (await r.json()) as { nonce?: unknown; expires_at?: unknown; message?: unknown; protocol_id?: unknown; key_id?: unknown };
        if (typeof c.nonce !== 'string' || typeof c.expires_at !== 'string' || typeof c.message !== 'string') return null;
        if (c.key_id !== c.nonce || !Array.isArray(c.protocol_id) || c.protocol_id[0] !== 2 || c.protocol_id[1] !== 'bwallet sign in') return null;
        if (!/^[A-Za-z0-9_-]{8,128}$/.test(c.nonce) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(c.expires_at)) return null;
        const { bwalletLoginMessage } = await import('./bwallet-login-message');
        if (c.message !== bwalletLoginMessage({ origin, nonce: c.nonce, expiresAt: c.expires_at })) return null;
        return { nonce: c.nonce, expires_at: c.expires_at };
    } catch {
        return null;
    }
}
