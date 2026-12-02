/** Small, pure display helpers shared by the room components. */

export const NAME_COLORS = ['#ff7a7a', '#ffa45c', '#b892ff', '#5fd38d', '#4ec5e8', '#6aa8ff', '#ff7ab6'] as const;

/** A stable colour per handle, so a name reads the same on every message. */
export function nameColor(handle: string | null | undefined): string {
    const h = (handle || '?').toLowerCase();
    let n = 0;
    for (let i = 0; i < h.length; i++) n = (n * 31 + h.charCodeAt(i)) >>> 0;
    return NAME_COLORS[n % NAME_COLORS.length];
}

/** "14:05" in the reader's locale, or '' for a missing/invalid time. */
export function clockTime(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** "2 Dec 2026", for the day dividers. */
export function dayLabel(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * An image URL safe to put in <img src>: https, or a same-origin path. Anything else (javascript:, data:,
 * protocol-relative //host, http) gives null, and the caller draws initials instead.
 */
export function safeImageUrl(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const s = raw.trim();
    if (s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\')) return s;
    try {
        const u = new URL(s);
        return u.protocol === 'https:' ? u.href : null;
    } catch {
        return null;
    }
}

/** A link safe to open: http(s) only. */
export function safeLinkUrl(raw: string | null | undefined): string | null {
    if (!raw) return null;
    try {
        const u = new URL(raw.trim());
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
    } catch {
        return null;
    }
}

const URL_IN_TEXT = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi;

/** Split message text into plain runs and http(s) links. Never produces HTML. */
export function linkParts(text: string): { text: string; href: string | null }[] {
    const out: { text: string; href: string | null }[] = [];
    let last = 0;
    for (const m of text.matchAll(URL_IN_TEXT)) {
        const i = m.index ?? 0;
        if (i > last) out.push({ text: text.slice(last, i), href: null });
        out.push({ text: m[0], href: safeLinkUrl(m[0]) });
        last = i + m[0].length;
    }
    if (last < text.length) out.push({ text: text.slice(last), href: null });
    return out;
}
