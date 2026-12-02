/**
 * The bChatX origin this client talks to (server side). https only, or http://localhost /
 * http://127.0.0.1 for a local server; a bare origin with no path.
 */
export const DEFAULT_API_BASE = 'https://www.bchatx.com';

export function apiBase(raw: string | undefined = process.env.BCHATX_API_BASE): string {
    const s = (raw || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
    let u: URL;
    try { u = new URL(s); } catch { throw new Error(`BCHATX_API_BASE is not a URL: ${s}`); }
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) {
        throw new Error('BCHATX_API_BASE must be https:// (or http://localhost for a local server)');
    }
    if (u.pathname !== '/' || u.search || u.hash || u.username || u.password) {
        throw new Error('BCHATX_API_BASE must be an origin, with no path');
    }
    return u.origin;
}
