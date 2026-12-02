import { flagOn } from './paid-post';
import { walletRefusalMessage } from './publish-client';
import { TwetchNotSupportedError, type TwetchWallet } from './twetch-wallet';

export const TWETCH_API = 'https://api.twetch.com';
export const twetchCrosspostEnabled = (): boolean => flagOn(process.env.NEXT_PUBLIC_TWETCH_CROSSPOST);
export const VIA_LINE = '\n\nvia bchatx.com';
export const twetchPostUrl = (txid: string) => `https://twetch.com/t/${txid}`;

export function withVia(text: string): string {
    const t = text.trim();
    return t.endsWith(VIA_LINE.trim()) ? t : t + VIA_LINE;
}

export interface CrosspostRecord { bchatTxid: string; twetchTxid: string; txHex: string; fee?: number; state: 'built' | 'posted'; at: number }

export interface CrosspostStore {
    get(bchatTxid: string): CrosspostRecord | null;
    put(r: CrosspostRecord): void;
}

const KEY = 'bchat.twetch.crosspost.v1';
export const localCrosspostStore: CrosspostStore = {
    get(id) {
        try { return (JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, CrosspostRecord>)[id] ?? null; } catch { return null; }
    },
    put(r) {
        try {
            const all = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, CrosspostRecord>;
            all[r.bchatTxid] = r;
            localStorage.setItem(KEY, JSON.stringify(all));
        } catch {  }
    },
};

export function memoryCrosspostStore(): CrosspostStore {
    const m = new Map<string, CrosspostRecord>();
    return { get: (id) => m.get(id) ?? null, put: (r) => { m.set(r.bchatTxid, r); } };
}

export type CrosspostResult =
    | { ok: true; twetchTxid: string; url: string; already: boolean }
    | { ok: false; error: string; declined?: boolean };

export interface CrosspostDeps {
    wallet: TwetchWallet;
    fetch?: typeof fetch;
    store?: CrosspostStore;
    api?: string;
    enabled?: boolean;
    now?: () => number;
}

const inFlight = new Map<string, Promise<CrosspostResult>>();

interface TwetchHttpError { status: number; message: string; code: string }

async function twetchJson(f: typeof fetch, url: string, init?: RequestInit): Promise<Record<string, unknown>> {
    const res = await f(url, init);
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
        const msg = typeof body.error === 'string' ? body.error : typeof body.message === 'string' ? body.message : '';
        const code = typeof body.code === 'string' ? body.code : '';
        throw Object.assign(new TwetchApiError(`Twetch said no${msg ? `: ${msg}` : ` (${res.status})`}.`), { status: res.status, code, detail: msg } as TwetchHttpError & { detail: string });
    }
    return body;
}

const isToll = (e: unknown) => /troll.?toll|\btoll\b/i.test(`${(e as { code?: string })?.code ?? ''} ${(e as { detail?: string })?.detail ?? ''}`);

export class TwetchApiError extends Error { constructor(m: string) { super(m); this.name = 'TwetchApiError'; } }

export function crosspostToTwetch(bchatTxid: string, text: string, deps: CrosspostDeps, replyTxid?: string): Promise<CrosspostResult> {
    if (!(deps.enabled ?? twetchCrosspostEnabled())) return Promise.resolve({ ok: false, error: 'Posting to Twetch is not switched on.' });
    const running = inFlight.get(bchatTxid);
    if (running) return running;
    const p = run(bchatTxid, text, deps, replyTxid).finally(() => inFlight.delete(bchatTxid));
    inFlight.set(bchatTxid, p);
    return p;
}

export const TWETCH_POSTS_PATH = '/v1/posts';

export function twetchPostBody(o: { userId: number; content: string; txHex: string; paidSats?: number; replyPostId?: number | null }): string {
    return JSON.stringify({ userId: o.userId, content: o.content, txHex: o.txHex, ...(o.paidSats != null ? { paidSats: o.paidSats } : {}), ...(o.replyPostId != null ? { replyPostId: o.replyPostId } : {}) });
}

export async function signedTwetchHeaders(wallet: TwetchWallet, userId: number, path: string, body: string, ts: number): Promise<Record<string, string>> {
    const signature = await wallet.signRequest({ method: 'POST', path, userId, ts, body });
    return { 'content-type': 'application/json', accept: 'application/json', 'x-twetch-user': String(userId), 'x-twetch-ts': String(ts), 'x-twetch-sig': signature };
}

async function run(bchatTxid: string, text: string, deps: CrosspostDeps, replyTxid?: string): Promise<CrosspostResult> {
    const f = deps.fetch ?? fetch;
    const store = deps.store ?? localCrosspostStore;
    const api = deps.api ?? TWETCH_API;
    const now = deps.now ?? Date.now;
    const prior = store.get(bchatTxid);
    if (prior?.state === 'posted') return { ok: true, twetchTxid: prior.twetchTxid, url: twetchPostUrl(prior.twetchTxid), already: true };
    try {
        const st = await deps.wallet.status();
        const userId = Number(st.userId);
        if (!st.linked || !Number.isSafeInteger(userId) || userId <= 0) throw new TwetchApiError('Link your Twetch account in bWalletX first (Settings › Twetch).');
        let replyPostId: number | null = null;
        if (replyTxid) {
            const p = await twetchJson(f, `${api}/v1/posts/by-txid/${encodeURIComponent(replyTxid)}`, { headers: { accept: 'application/json' } })
                .catch(() => { throw new TwetchApiError('Could not find the post you replied to on Twetch.'); });
            replyPostId = Number(p.id);
            if (!Number.isSafeInteger(replyPostId)) throw new TwetchApiError('Could not find the post you replied to on Twetch.');
        }
        let txHex = prior?.txHex, twetchTxid = prior?.twetchTxid, fee = prior?.fee;
        const content = withVia(text).trim();
        if (!txHex || !twetchTxid) {
            const b = await deps.wallet.buildPost({ text: content, ...(replyTxid ? { replyTxid } : {}) });
            txHex = b.txHex; twetchTxid = b.txid; fee = b.fee;
            store.put({ bchatTxid, twetchTxid, txHex, fee, state: 'built', at: Date.now() });
        }
        await twetchJson(f, `${api}/v1/wallet/broadcast`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHex }),
        }).catch(() => null);
        const body = twetchPostBody({ userId, content, txHex, paidSats: fee, replyPostId });
        const send = async () => twetchJson(f, `${api}${TWETCH_POSTS_PATH}`, {
            method: 'POST', headers: await signedTwetchHeaders(deps.wallet, userId, TWETCH_POSTS_PATH, body, now()), body,
        });
        try { await send(); } catch (e) {
            if ((e as { status?: number }).status !== 401) throw e;
            await send();
        }
        store.put({ bchatTxid, twetchTxid, txHex, state: 'posted', at: Date.now() });
        return { ok: true, twetchTxid, url: twetchPostUrl(twetchTxid), already: false };
    } catch (e) {
        const refused = walletRefusalMessage(e);
        if (refused) return { ok: false, declined: true, error: 'Your wallet declined, so nothing went to Twetch. Your bChatX post is up.' };
        if (e instanceof TwetchNotSupportedError || (e as { code?: string })?.code === 'NOT_SUPPORTED')
            return { ok: false, error: 'Update bWalletX: this version cannot sign Twetch requests yet, so nothing went to Twetch. Your bChatX post is up.' };
        if (isToll(e)) return { ok: false, error: 'That Twetch post asks for a Trolltoll to reply. bChatX does not pay tolls, so nothing was sent or charged. Your bChatX post is up.' };
        const m = e instanceof Error ? e.message : 'Could not post to Twetch.';
        return { ok: false, error: `${m} Your bChatX post is up; tap retry to send it to Twetch.` };
    }
}
