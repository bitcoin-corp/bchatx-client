import type { FeedSource, PostThread, PublicRoomPage, PublicRoomMessage, TimelinePage } from './types.ts';

export const DEFAULT_BASE_URL = 'https://www.bchatx.com';

export interface ClientOptions {
    /**
     * The bChatX origin to call, e.g. https://www.bchatx.com. An empty string means "same origin"
     * (relative URLs), for an app that proxies /api to bChatX itself.
     */
    baseUrl?: string;
    /** A fetch implementation (defaults to the global one). */
    fetch?: typeof fetch;
    /** Per-request timeout. Default 15 s. */
    timeoutMs?: number;
}

/** A non-2xx answer from bChatX. `code` is the server's `error` string when it sent one. */
export class BchatxApiError extends Error {
    readonly status: number;
    readonly code: string | null;
    /** Seconds to wait before retrying, from Retry-After on a 429/503. */
    readonly retryAfter: number | null;
    constructor(status: number, code: string | null, retryAfter: number | null) {
        super(code ? `bChatX API error ${status}: ${code}` : `bChatX API error ${status}`);
        this.name = 'BchatxApiError';
        this.status = status;
        this.code = code;
        this.retryAfter = retryAfter;
    }
}

/** Accepts https origins, http://localhost / http://127.0.0.1, or '' (same origin). Throws otherwise. */
export function normaliseBaseUrl(raw: string | undefined): string {
    if (raw === '') return '';
    const s = (raw ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
    let u: URL;
    try { u = new URL(s); } catch { throw new TypeError(`baseUrl is not a URL: ${s}`); }
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) {
        throw new TypeError('baseUrl must be https:// (or http://localhost)');
    }
    if (u.pathname !== '/' || u.search || u.hash || u.username || u.password) {
        throw new TypeError('baseUrl must be a bare origin');
    }
    return u.origin;
}

/** Room tickers are exact upper case, A-Z 0-9 and _, 1-32 long; the server answers 400 to anything else. */
export function canonicalTicker(raw: string): string | null {
    const t = String(raw ?? '').trim().replace(/^\$/, '').toUpperCase();
    return /^[A-Z0-9_]{1,32}$/.test(t) ? t : null;
}

export const isTxid = (t: string): boolean => /^[0-9a-f]{64}$/i.test(t);

function retryAfterOf(h: string | null): number | null {
    if (!h) return null;
    const n = Number(h.trim());
    return Number.isFinite(n) && n >= 0 ? Math.min(n, 3600) : null;
}

export function createBchatxClient(opts: ClientOptions = {}) {
    const base = normaliseBaseUrl(opts.baseUrl);
    const doFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
    const timeoutMs = opts.timeoutMs ?? 15_000;

    async function get<T>(path: string): Promise<T> {
        // credentials: 'omit' — these are public reads. Never send a bChatX cookie from another origin.
        const res = await doFetch(`${base}${path}`, {
            method: 'GET',
            credentials: 'omit',
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
            let code: string | null = null;
            try { const j = await res.json(); code = typeof j?.error === 'string' ? j.error : null; } catch { /* not JSON */ }
            throw new BchatxApiError(res.status, code, retryAfterOf(res.headers.get('retry-after')));
        }
        return (await res.json()) as T;
    }

    return {
        baseUrl: base,

        /** One page of the public timeline. Pass the previous page's `next` as `cursor` for older posts. */
        timeline(o: { source?: FeedSource; cursor?: string | null } = {}): Promise<TimelinePage> {
            const q = new URLSearchParams();
            if (o.source && o.source !== 'all') q.set('source', o.source);
            if (o.cursor) q.set('cursor', o.cursor);
            const s = q.toString();
            return get<TimelinePage>(`/api/feed/timeline${s ? `?${s}` : ''}`);
        },

        /** A post with its parent and replies. `tw` is a Twetch post's numeric id, when known. */
        post(txid: string, o: { tw?: number } = {}): Promise<PostThread> {
            if (!isTxid(txid)) return Promise.reject(new TypeError('txid must be 64 hex characters'));
            const q = o.tw && Number.isSafeInteger(o.tw) && o.tw > 0 ? `?tw=${o.tw}` : '';
            return get<PostThread>(`/api/feed/post/${txid.toLowerCase()}${q}`);
        },

        /**
         * A page of a public room's messages. Only rooms bChatX has opened to public reading answer
         * (others: 404 not_found or 403 not_public). Use `before` for older pages and `since` to poll.
         */
        roomMessages(ticker: string, o: { limit?: number; before?: string | null; since?: string | null } = {}): Promise<PublicRoomPage> {
            const t = canonicalTicker(ticker);
            if (!t) return Promise.reject(new TypeError('ticker must be 1-32 characters of A-Z, 0-9 or _'));
            if (o.before && o.since) return Promise.reject(new TypeError('pass before or since, not both'));
            const q = new URLSearchParams();
            if (o.limit != null) q.set('limit', String(Math.max(1, Math.min(50, Math.trunc(o.limit)))));
            if (o.before) q.set('before', o.before);
            if (o.since) q.set('since', o.since);
            const s = q.toString();
            return get<PublicRoomPage>(`/api/public/rooms/${t}/messages${s ? `?${s}` : ''}`);
        },
    };
}

export type BchatxClient = ReturnType<typeof createBchatxClient>;

/** Merge messages by id (a later copy replaces an earlier one, e.g. after an edit) and sort oldest first. */
export function mergeRoomMessages(current: readonly PublicRoomMessage[], incoming: readonly PublicRoomMessage[]): PublicRoomMessage[] {
    const byId = new Map<string, PublicRoomMessage>();
    for (const m of current) byId.set(m.id, m);
    for (const m of incoming) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
}
