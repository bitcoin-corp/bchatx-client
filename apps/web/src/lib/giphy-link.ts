import { parseVideoLink } from './video-embed';

export interface GiphyGif {
    id: string;
    src: string;
    page: string;
}

const ID = /^[A-Za-z0-9]{6,40}$/;
const PAGE_HOSTS = new Set(['giphy.com', 'www.giphy.com']);
const MEDIA_HOST = /^(?:media[0-4]?|i)\.giphy\.com$/;
const V1_SEGMENT = /^v1\.[A-Za-z0-9_=-]+$/;
const MEDIA_FILE = /^[A-Za-z0-9_-]+\.(?:gif|webp|mp4)$/i;

const gifOf = (id: string): GiphyGif | null => (ID.test(id)
    ? { id, src: `https://i.giphy.com/${id}.gif`, page: `https://giphy.com/gifs/${id}` }
    : null);

export function giphyGif(raw: string | null | undefined): GiphyGif | null {
    if (!raw) return null;
    let u: URL;
    try { u = new URL(raw.trim()); } catch { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    const seg = u.pathname.split('/').filter(Boolean);

    if (PAGE_HOSTS.has(host)) {
        if (seg.length !== 2) return null;
        if (seg[0] === 'embed') return gifOf(seg[1]);
        if (seg[0] === 'gifs' || seg[0] === 'stickers') return gifOf(seg[1].split('-').pop() ?? '');
        return null;
    }
    if (MEDIA_HOST.test(host)) {
        if (host === 'i.giphy.com' && seg.length === 1) {
            const m = seg[0].match(/^([A-Za-z0-9]+)\.(?:gif|webp)$/i);
            return m ? gifOf(m[1]) : null;
        }
        if (seg[0] !== 'media') return null;
        const rest = seg.length === 4 && V1_SEGMENT.test(seg[1]) ? seg.slice(2) : seg.slice(1);
        if (rest.length !== 2 || !MEDIA_FILE.test(rest[1])) return null;
        return gifOf(rest[0]);
    }
    return null;
}

export function giphyOnlyMessage(text: string | null | undefined): GiphyGif | null {
    const t = (text ?? '').trim();
    if (!t || /\s/.test(t)) return null;
    return giphyGif(t);
}

export const GIF_LABEL = 'GIF';
export function gifOrText(text: string | null | undefined): string {
    return giphyOnlyMessage(text) ? GIF_LABEL : (text ?? '');
}

export function pickPreviewUrl(urls: string[]): string | null {
    return urls.find((u) => parseVideoLink(u) && !giphyGif(u))
        ?? urls.find((u) => giphyGif(u))
        ?? urls[0] ?? null;
}
