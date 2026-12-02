export const RETURN_GLOBAL = '__bwxReturn';
export const FOLD_PREFIX = 'bchat.bwx.fold.';
export const RETURNED_KEY = 'bchat.bwx.returned';
export const RETURNED_EVENT = 'bchat:bwx-returned';
const FOLD_TTL_MS = 10 * 60_000;
const RETURNED_TTL_MS = 2 * 60_000;

export const isReturnHash = (h: string) => /(^#|&)bwx=ok(&|$)/.test(h);

export function bwxReturnBootScript(): string {
    return `(function(){try{var w=window,l=w.location,h=w.history;`
        + `function s(){var x=l.hash;if(!/(^#|&)bwx=ok(&|$)/.test(x))return;w.${RETURN_GLOBAL}=x;`
        + `try{h.replaceState(h.state,'',l.pathname+l.search)}catch(e){}}`
        + `s();w.addEventListener('hashchange',s)}catch(e){}})();`;
}

type W = Record<string, unknown>;
const win = (): W | null => (typeof window === 'undefined' ? null : (window as unknown as W));

export function bootReturnHash(): string {
    const v = win()?.[RETURN_GLOBAL];
    return typeof v === 'string' && isReturnHash(v) ? v : '';
}

export function clearBootReturn(): void {
    const w = win();
    if (!w) return;
    w[RETURN_GLOBAL] = '';
    try {
        if (isReturnHash(location.hash)) history.replaceState(history.state, '', `${location.pathname}${location.search}`);
    } catch {  }
}

export type FoldMode = 'sign-in' | 'link';

export interface FoldRecord {
    nonce: string;
    expires_at: string;
    mode: FoldMode;
    href: string;
    at: number;
}

const storage = (kind: 'local' | 'session'): Storage | null => {
    try { return kind === 'local' ? globalThis.localStorage ?? null : globalThis.sessionStorage ?? null; } catch { return null; }
};

export function safeLocalPath(p: unknown): string | null {
    if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//') || p.startsWith('/\\') || p.length > 2048) return null;
    return p;
}

export function saveFold(r: Omit<FoldRecord, 'at'>, now = Date.now()): void {
    const s = storage('local');
    if (!s) return;
    try {
        pruneFolds(s, now);
        s.setItem(FOLD_PREFIX + r.nonce, JSON.stringify({ ...r, at: now }));
    } catch {  }
}

export function takeFold(nonce: string, now = Date.now()): FoldRecord | null {
    const s = storage('local');
    if (!s || !nonce) return null;
    try {
        const raw = s.getItem(FOLD_PREFIX + nonce);
        s.removeItem(FOLD_PREFIX + nonce);
        if (!raw) return null;
        const r = JSON.parse(raw) as Partial<FoldRecord>;
        if (r.nonce !== nonce || typeof r.expires_at !== 'string' || (r.mode !== 'sign-in' && r.mode !== 'link')) return null;
        if (typeof r.at !== 'number' || now - r.at > FOLD_TTL_MS) return null;
        return { nonce, expires_at: r.expires_at, mode: r.mode, href: safeLocalPath(r.href) ?? '/', at: r.at };
    } catch {
        return null;
    }
}

function pruneFolds(s: Storage, now: number) {
    const drop: string[] = [];
    for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (!k?.startsWith(FOLD_PREFIX)) continue;
        try {
            const r = JSON.parse(s.getItem(k) || 'null') as { at?: unknown } | null;
            if (!r || typeof r.at !== 'number' || now - r.at > FOLD_TTL_MS) drop.push(k);
        } catch { drop.push(k); }
    }
    for (const k of drop) s.removeItem(k);
}

export interface ReturnedSignIn {
    mode: FoldMode;
    out?: Record<string, unknown>;
    paired?: boolean;
    identityKey?: string;
    error?: string;
    at: number;
}

export function stashReturned(r: Omit<ReturnedSignIn, 'at'>, now = Date.now()): void {
    const s = storage('session');
    if (!s) return;
    const out = r.out ? Object.fromEntries(Object.entries(r.out).filter(([k]) => k !== 'token')) : undefined;
    try { s.setItem(RETURNED_KEY, JSON.stringify({ ...r, ...(out && { out }), at: now })); } catch {  }
}

export function peekReturned(now = Date.now()): ReturnedSignIn | null {
    const s = storage('session');
    if (!s) return null;
    try {
        const r = JSON.parse(s.getItem(RETURNED_KEY) || 'null') as ReturnedSignIn | null;
        if (!r || typeof r.at !== 'number' || now - r.at > RETURNED_TTL_MS || (r.mode !== 'sign-in' && r.mode !== 'link')) {
            if (r) s.removeItem(RETURNED_KEY);
            return null;
        }
        return r;
    } catch {
        return null;
    }
}

export function takeReturned(mode: FoldMode, now = Date.now()): ReturnedSignIn | null {
    const r = peekReturned(now);
    if (!r || r.mode !== mode) return null;
    try { storage('session')?.removeItem(RETURNED_KEY); } catch {  }
    return r;
}

export function dropReturned(): void {
    try { storage('session')?.removeItem(RETURNED_KEY); } catch {  }
}
