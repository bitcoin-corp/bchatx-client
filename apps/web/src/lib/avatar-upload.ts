export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MAX_PX = 512;

export type AvatarMime = 'image/gif' | 'image/png' | 'image/webp' | 'image/jpeg';
export const AVATAR_EXT: Record<AvatarMime, string> = { 'image/gif': 'gif', 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg' };

export interface AvatarInfo { mime: AvatarMime; width: number; height: number; animated: boolean }
export type AvatarCheck = ({ ok: true } & AvatarInfo) | { ok: false; error: string };

const DATA_URL = /^data:[^;,]*;base64,([A-Za-z0-9+/]+={0,2})$/;

export function dataUrlBase64(v: unknown): string | null {
    if (typeof v !== 'string') return null;
    const m = v.match(DATA_URL);
    return m && m[1].length % 4 === 0 ? m[1] : null;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u24le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];

function gif(b: Uint8Array): AvatarInfo | null {
    if (b.length < 10) return null;
    const sig = ascii(b, 0, 6);
    if (sig !== 'GIF87a' && sig !== 'GIF89a') return null;
    let frames = 0;
    for (let i = 13; i < b.length - 1 && frames < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9) frames++;
    return { mime: 'image/gif', width: u16le(b, 6), height: u16le(b, 8), animated: frames > 1 };
}

function png(b: Uint8Array): AvatarInfo | null {
    const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (b.length < 24 || SIG.some((v, i) => b[i] !== v) || ascii(b, 12, 4) !== 'IHDR') return null;
    let animated = false;
    for (let at = 8; at + 8 <= b.length;) {
        const len = u32be(b, at);
        const type = ascii(b, at + 4, 4);
        if (type === 'acTL') { animated = true; break; }
        if (type === 'IDAT' || type === 'IEND') break;
        at += 12 + len;
    }
    return { mime: 'image/png', width: u32be(b, 16), height: u32be(b, 20), animated };
}

function webp(b: Uint8Array): AvatarInfo | null {
    if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null;
    const chunk = ascii(b, 12, 4);
    if (chunk === 'VP8X') {
        return { mime: 'image/webp', width: u24le(b, 24) + 1, height: u24le(b, 27) + 1, animated: (b[20] & 0x02) !== 0 };
    }
    if (chunk === 'VP8 ') {
        if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
        return { mime: 'image/webp', width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff, animated: false };
    }
    if (chunk === 'VP8L') {
        if (b[20] !== 0x2f) return null;
        const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
        return { mime: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, animated: false };
    }
    return null;
}

function jpeg(b: Uint8Array): AvatarInfo | null {
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
    for (let at = 2; at + 9 < b.length;) {
        if (b[at] !== 0xff) { at++; continue; }
        const marker = b[at + 1];
        if (marker === 0xff) { at++; continue; }
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; continue; }
        const len = u16be(b, at + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            return { mime: 'image/jpeg', width: u16be(b, at + 7), height: u16be(b, at + 5), animated: false };
        }
        if (marker === 0xda || len < 2) return null;
        at += 2 + len;
    }
    return null;
}

export const COVER_MAX_PX = 2048;

export function checkAvatarBytes(b: Uint8Array, maxPx: number = AVATAR_MAX_PX): AvatarCheck {
    if (!b.length) return { ok: false, error: 'Choose an image.' };
    if (b.length > AVATAR_MAX_BYTES) return { ok: false, error: 'That image is over 2 MB. Try a smaller one.' };
    const info = gif(b) ?? png(b) ?? webp(b) ?? jpeg(b);
    if (!info) return { ok: false, error: 'Use a GIF, PNG, WebP or JPEG image.' };
    if (!(info.width > 0) || !(info.height > 0)) return { ok: false, error: 'That image could not be read.' };
    if (info.width > maxPx || info.height > maxPx) {
        return { ok: false, error: `That image is ${info.width}×${info.height}. Use one at most ${maxPx}×${maxPx}.` };
    }
    return { ok: true, ...info };
}

export function avatarPath(sha256Hex: string, mime: AvatarMime): string {
    return `/api/public/avatar/${sha256Hex}.${AVATAR_EXT[mime]}`;
}

export function coverPath(sha256Hex: string, mime: AvatarMime): string {
    return `/api/public/cover/${sha256Hex}.${AVATAR_EXT[mime]}`;
}

export function parseAvatarFile(file: string): { sha256: string; ext: string } | null {
    const m = /^([0-9a-f]{64})\.(gif|png|webp|jpg)$/.exec(file);
    return m ? { sha256: m[1], ext: m[2] } : null;
}

const OWN_ANIMATABLE = /\/api\/public\/(avatar|cover)\/[0-9a-f]{64}\.(gif|webp|png)$/;

export function stillSrcOf(src: string | null | undefined): string | null {
    if (!src) return null;
    const bare = src.split('?')[0];
    return OWN_ANIMATABLE.test(bare) ? `${bare}?still=1` : null;
}

export function avatarSrcFor(src: string, opts: { moving: boolean; reducedMotion: boolean }): string {
    const still = stillSrcOf(src);
    if (!still) return src;
    return opts.moving && !opts.reducedMotion ? src : still;
}
