export const FEED_TERMS_VERSION = 1;

export const FEED_TERMS: readonly string[] = [
    'No objectionable content: nothing sexual involving minors, no harassment, hate, threats, scams, impersonation or illegal content. No tolerance — accounts that post it are removed.',
    'Posts are written to the Bitcoin SV blockchain with your wallet’s signature. They are public and PERMANENT — nobody, including us, can delete them from the chain.',
    'We moderate what bChatX SHOWS: reported posts are reviewed within 24 hours and removed from the bChatX feed, and abusive accounts are ejected.',
    'Use ⋯ on any post to report it, mute its author, or block them.',
];

export const AUTHOR_KEY_RE = /^(addr|bap|twetch|treechat):[^\s]{1,120}$/;

export type MuteKind = 'mute' | 'block';

export function parseMuteBody(body: unknown):
    | { ok: true; key: string; kind: MuteKind; txid: string | null }
    | { ok: false; error: string } {
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const key = typeof b.key === 'string' ? b.key.trim() : '';
    if (!AUTHOR_KEY_RE.test(key)) return { ok: false, error: 'key must be addr:|bap:|twetch:|treechat:<id>' };
    const kind = b.kind === 'block' ? 'block' : b.kind === undefined || b.kind === 'mute' ? 'mute' : null;
    if (!kind) return { ok: false, error: 'kind must be mute or block' };
    const txid = typeof b.txid === 'string' && /^[0-9a-f]{64}$/i.test(b.txid) ? b.txid.toLowerCase() : null;
    return { ok: true, key, kind, txid };
}

export const termsCurrent = (row: { version?: unknown } | null | undefined): boolean =>
    !!row && Number(row.version) >= FEED_TERMS_VERSION;
