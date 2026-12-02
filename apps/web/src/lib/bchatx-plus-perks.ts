import { plusStatus, type CreditedPayment } from './bchatx-plus';

export const FREE_POST_CHARS = 2000;
export const PLUS_POST_CHARS = 10_000;

export function postCharLimit(entitled: boolean): number {
    return entitled ? PLUS_POST_CHARS : FREE_POST_CHARS;
}

export function postLengthError(text: string, entitled: boolean): string | null {
    const n = text.trim().length;
    const limit = postCharLimit(entitled);
    if (n <= limit) return null;
    return entitled || n > PLUS_POST_CHARS
        ? `Keep it under ${limit.toLocaleString('en-GB')} characters.`
        : `Posts over ${FREE_POST_CHARS.toLocaleString('en-GB')} characters need bChatX Plus.`;
}

export const SERVER_SLACK_CHARS = 400;

export function serverLengthVerdict(chars: number, entitled: boolean): 'ok' | 'needs_plus' | 'too_long' {
    if (chars <= FREE_POST_CHARS + SERVER_SLACK_CHARS) return 'ok';
    if (chars > PLUS_POST_CHARS + SERVER_SLACK_CHARS) return 'too_long';
    return entitled ? 'ok' : 'needs_plus';
}

export function showPlusUpsell(textLength: number, entitled: boolean): boolean {
    return !entitled && textLength >= FREE_POST_CHARS;
}

export function badgeEligible(post: { source: string; author: { handle?: string | null } }): boolean {
    return post.source === 'bchat' && typeof post.author.handle === 'string' && post.author.handle.trim().length > 0;
}

export const PLUS_BATCH_MAX = 60;

export function plusBatch(handles: readonly (string | null | undefined)[]): string[] {
    const out: string[] = [];
    for (const h of handles) {
        const v = typeof h === 'string' ? h.trim().toLowerCase().replace(/^[@$]/, '') : '';
        if (v && !out.includes(v)) out.push(v);
        if (out.length >= PLUS_BATCH_MAX) break;
    }
    return out;
}

export function entitledFromRows(rows: readonly { handle: string; paid_at: string; days: number | string; txid?: string }[], now: number): Set<string> {
    const by = new Map<string, CreditedPayment[]>();
    for (const r of rows) {
        const h = String(r.handle || '').trim().toLowerCase();
        const at = Date.parse(r.paid_at);
        if (!h || !Number.isFinite(at)) continue;
        by.set(h, [...(by.get(h) ?? []), { txid: r.txid ?? '', at, days: Number(r.days) || 0 }]);
    }
    const out = new Set<string>();
    for (const [h, pays] of by) if (plusStatus(pays, now).entitled) out.add(h);
    return out;
}

export function sortRepliesByPriority<T extends { at: number; txid: string; author: { plus?: boolean } }>(replies: readonly T[]): T[] {
    return [...replies].sort((a, b) =>
        (b.author.plus ? 1 : 0) - (a.author.plus ? 1 : 0) || a.at - b.at || (a.txid < b.txid ? -1 : a.txid > b.txid ? 1 : 0));
}
