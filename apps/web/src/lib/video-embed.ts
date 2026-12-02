export type VideoProvider = 'youtube' | 'vimeo' | 'file';

export interface VideoLink {
    provider: VideoProvider;
    url: string;
    id: string;
    start: number;
    portrait: boolean;
    live: boolean;
}

const YT_HOSTS = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com)$/i;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const VIDEO_FILE = /\.(mp4|m4v|webm|mov)$/i;

export function parseStart(raw: string | null | undefined): number {
    if (!raw) return 0;
    const s = raw.trim().toLowerCase();
    if (/^\d+$/.test(s)) return clampStart(Number(s));
    if (/^\d+(?::\d{1,2}){1,2}$/.test(s)) {
        return clampStart(s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0));
    }
    const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    if (!m || (!m[1] && !m[2] && !m[3])) return 0;
    return clampStart(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
}
const clampStart = (n: number) => (Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 24 * 3600) : 0);

export function parseVideoLink(raw: string): VideoLink | null {
    let u: URL;
    try { u = new URL(raw.trim()); } catch { return null; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    const path = u.pathname;
    const hashT = new URLSearchParams(u.hash.replace(/^#/, '')).get('t');
    const start = parseStart(u.searchParams.get('t') ?? u.searchParams.get('start') ?? hashT);

    if (host === 'youtu.be') {
        const id = path.split('/')[1] ?? '';
        return YT_ID.test(id) ? { provider: 'youtube', url: raw, id, start, portrait: false, live: false } : null;
    }
    if (YT_HOSTS.test(host)) {
        let id = '';
        let portrait = false;
        let live = false;
        const seg = path.split('/').filter(Boolean);
        if (path === '/watch') id = u.searchParams.get('v') ?? '';
        else if (seg[0] === 'shorts') { id = seg[1] ?? ''; portrait = true; }
        else if (seg[0] === 'live') { id = seg[1] ?? ''; live = true; }
        else if (seg[0] === 'embed' || seg[0] === 'v') id = seg[1] ?? '';
        return YT_ID.test(id) ? { provider: 'youtube', url: raw, id, start, portrait, live } : null;
    }
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
        const m = path.match(/^\/(?:video\/)?(\d{6,12})(?:\/|$)/);
        return m ? { provider: 'vimeo', url: raw, id: m[1], start, portrait: false, live: false } : null;
    }
    if (u.protocol === 'https:' && VIDEO_FILE.test(path)) {
        return { provider: 'file', url: raw, id: raw, start, portrait: false, live: false };
    }
    return null;
}

export function embedSrc(v: VideoLink): string | null {
    if (v.provider === 'youtube') {
        const q = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', playsinline: '1' });
        if (v.start) q.set('start', String(v.start));
        return `https://www.youtube-nocookie.com/embed/${v.id}?${q}`;
    }
    if (v.provider === 'vimeo') {
        return `https://player.vimeo.com/video/${v.id}?autoplay=1&dnt=1${v.start ? `#t=${v.start}s` : ''}`;
    }
    return null;
}

export function knownThumb(v: VideoLink): string | null {
    return v.provider === 'youtube' ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : null;
}

export function fileSrc(v: VideoLink): string {
    if (!v.start) return v.url;
    return `${v.url.split('#')[0]}#t=${v.start}`;
}

export const EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox';
export const EMBED_ALLOW = 'autoplay; encrypted-media; picture-in-picture; fullscreen';

export const providerLabel = (p: VideoProvider) => (p === 'youtube' ? 'YouTube' : p === 'vimeo' ? 'Vimeo' : 'Video');

export function startLabel(sec: number): string {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = String(sec % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function firstVideoLink(urls: string[]): VideoLink | null {
    for (const u of urls) {
        const v = parseVideoLink(u);
        if (v) return v;
    }
    return null;
}

const BARE_YT_RE = /(^|[\s(<"'])((?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s<>"']+[^\s<>"'.,;:!?)\]}])/gi;
export function bareVideoUrls(text: string | null | undefined): string[] {
    if (!text) return [];
    const out: string[] = [];
    for (const m of text.matchAll(BARE_YT_RE)) {
        const u = `https://${m[2]}`;
        if (parseVideoLink(u) && !out.includes(u)) out.push(u);
    }
    return out;
}

export const YOUTUBE_SITE = 'YouTube';

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

export const youtubeOembedUrl = (id: string) => `https://www.youtube.com/oembed?url=${encodeURIComponent(youtubeWatchUrl(id))}&format=json`;

export function previewFromYoutubeOembed(url: string, id: string, json: unknown): {
    url: string; final_url: string; site_name: string; title: string | null; description: string | null;
    image_url: string; favicon_url: null; ok: boolean;
} {
    const j = (json && typeof json === 'object' ? json : {}) as { title?: unknown; author_name?: unknown };
    const s = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null);
    const title = s(j.title, 300);
    return {
        url,
        final_url: youtubeWatchUrl(id),
        site_name: YOUTUBE_SITE,
        title,
        description: s(j.author_name, 120),
        image_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        favicon_url: null,
        ok: !!title,
    };
}
