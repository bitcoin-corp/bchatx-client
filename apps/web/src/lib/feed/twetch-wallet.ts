export const TWETCH_CALLS = {
    status: 'twetch.status',
    loginSign: 'twetch.loginSign',
    buildPost: 'twetch.buildPost',
    signRequest: 'twetch.signRequest',
} as const;

export type TwetchTransport = (action: `twetch.${string}`, params: unknown) => Promise<unknown>;

export interface TwetchStatus { linked: boolean; handle?: string; userId?: string; publicKey?: string }
export interface TwetchLoginSig { signature: string; publicKey: string; address: string }
export interface TwetchBuilt { txHex: string; txid: string; fee?: number }
export interface TwetchRequestToSign { method: 'POST'; path: string; userId: number; ts: number; body: string }

export interface TwetchWallet {
    status(): Promise<TwetchStatus>;
    loginSign(challenge: string): Promise<TwetchLoginSig>;
    buildPost(input: { text: string; replyTxid?: string }): Promise<TwetchBuilt>;
    signRequest(req: TwetchRequestToSign): Promise<string>;
}

export const twetchSigMessage = (r: { method: string; path: string; userId: number; ts: number; body: string }) =>
    `${r.method.toUpperCase()}\n${r.path.split('?')[0]}\n${r.userId}\n${r.ts}\n${r.body}`;

const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export const phoneTwetchTransport: TwetchTransport = async (action, params) => {
    const pw = await import('./phone-wallet');
    if (!pw.storedPhonePairing()) throw new pw.PhoneNotPairedError();
    return pw.phoneRequest(action, params, { timeoutMs: 120_000 });
};

export class TwetchNotSupportedError extends Error {
    code = 'NOT_SUPPORTED';
    constructor() { super('This wallet does not support Twetch yet.'); }
}

export async function cwiTwetchRequest(provider: unknown, action: `twetch.${string}`, params: unknown): Promise<unknown> {
    const req = (provider as { request?: unknown } | null)?.request;
    if (typeof req !== 'function') throw new TwetchNotSupportedError();
    try {
        return await (req as (a: { method: string; params: unknown }) => Promise<unknown>).call(provider, { method: action, params: params ?? {} });
    } catch (e) {
        const code = String((e as { code?: unknown })?.code ?? '');
        const msg = String((e as { message?: unknown })?.message ?? '');
        if (code === 'NOT_SUPPORTED' || code === '-32601' || /not.?supported|unknown method|method not found/i.test(msg)) throw new TwetchNotSupportedError();
        throw e;
    }
}

async function extensionProvider(): Promise<unknown | null> {
    if (typeof window === 'undefined') return null;
    const { discoverBwalletxExtension } = await import('@/lib/bwallet-signin');
    const ext = await discoverBwalletxExtension(1500).catch(() => null);
    if (ext && typeof (ext as { request?: unknown }).request === 'function') return ext;
    const cwi = (window as unknown as { CWI?: unknown }).CWI;
    return cwi && typeof cwi === 'object' ? cwi : ext;
}

export const extensionTwetchTransport: TwetchTransport = async (action, params) => {
    const p = await extensionProvider();
    if (!p) throw new TwetchNotSupportedError();
    return cwiTwetchRequest(p, action, params);
};

export const autoTwetchTransport: TwetchTransport = async (action, params) => {
    const pw = await import('./phone-wallet');
    return pw.storedPhonePairing() ? phoneTwetchTransport(action, params) : extensionTwetchTransport(action, params);
};

export async function twetchLinkStatus(w: TwetchWallet = twetchWallet()): Promise<TwetchStatus> {
    try { return await w.status(); } catch { return { linked: false }; }
}

export function twetchWallet(call: TwetchTransport = autoTwetchTransport): TwetchWallet {
    return {
        async status() {
            const r = obj(await call(TWETCH_CALLS.status, {}));
            return {
                linked: r.linked === true,
                ...(str(r.handle) ? { handle: r.handle } : {}),
                ...(str(r.userId) || typeof r.userId === 'number' ? { userId: String(r.userId) } : {}),
                ...(str(r.publicKey) ? { publicKey: r.publicKey } : {}),
            };
        },
        async loginSign(challenge) {
            const r = obj(await call(TWETCH_CALLS.loginSign, { challenge }));
            if (!str(r.signature) || !str(r.publicKey) || !str(r.address)) throw new Error('Your wallet returned an incomplete Twetch login signature.');
            return { signature: r.signature, publicKey: r.publicKey, address: r.address };
        },
        async buildPost({ text, replyTxid }) {
            const r = obj(await call(TWETCH_CALLS.buildPost, { text, ...(replyTxid ? { replyTxid } : {}) }));
            if (!str(r.txHex) || !str(r.txid) || !/^[0-9a-f]{64}$/i.test(r.txid)) throw new Error('Your wallet did not return a Twetch post transaction.');
            const fee = Number(r.fee);
            return { txHex: r.txHex, txid: r.txid.toLowerCase(), ...(Number.isSafeInteger(fee) && fee > 0 ? { fee } : {}) };
        },
        async signRequest(req) {
            let raw: unknown;
            try { raw = await call(TWETCH_CALLS.signRequest, { ...req, message: twetchSigMessage(req) }); } catch (e) {
                const code = String((e as { code?: unknown })?.code ?? '');
                const msg = String((e as { message?: unknown })?.message ?? '');
                if (['NOT_SUPPORTED', '-32601', 'UNKNOWN_ACTION', 'INVALID_ACTION'].includes(code) || /not.?supported|unknown (method|action)|method not found|unsupported/i.test(msg)) throw new TwetchNotSupportedError();
                throw e;
            }
            const r = obj(raw);
            if (!str(r.signature)) throw new Error('Your wallet did not sign the Twetch request.');
            return r.signature;
        },
    };
}
