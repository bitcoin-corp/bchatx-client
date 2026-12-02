export const MAX_EMPTY_AUTO_PAGES = 2;
export const DEFAULT_RETRY_SECONDS = 30;
export const MAX_RETRY_SECONDS = 120;

export type PagingState = {
    emptyStreak: number;
    paused: boolean;
};

export const FRESH_PAGING: PagingState = { emptyStreak: 0, paused: false };

export function afterPage(state: PagingState, addedVisible: number): PagingState {
    if (addedVisible > 0) return { emptyStreak: 0, paused: false };
    const emptyStreak = state.emptyStreak + 1;
    return { emptyStreak, paused: emptyStreak >= MAX_EMPTY_AUTO_PAGES };
}

export function canAutoLoad(s: { inFlight: boolean; done: boolean; error: boolean; cursor: string | null; paging: PagingState; retryAt: number | null }): boolean {
    return !s.inFlight && !s.done && !s.error && !!s.cursor && !s.paging.paused && s.retryAt === null;
}

export function retryAfterSeconds(header: string | null | undefined, now = Date.now()): number {
    const raw = (header || '').trim();
    let n = NaN;
    if (/^\d+$/.test(raw)) n = Number(raw);
    else if (raw) {
        const t = Date.parse(raw);
        if (Number.isFinite(t)) n = Math.ceil((t - now) / 1000);
    }
    if (!Number.isFinite(n)) n = DEFAULT_RETRY_SECONDS;
    return Math.max(1, Math.min(MAX_RETRY_SECONDS, n));
}

export function timelineUrl(source: string, cursor: string | null): string {
    const q = new URLSearchParams();
    if (source && source !== 'all') q.set('source', source);
    if (cursor) q.set('cursor', cursor);
    const s = q.toString();
    return `/api/feed/timeline${s ? `?${s}` : ''}`;
}
