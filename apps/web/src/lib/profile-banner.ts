export const BANNER_WIDTH = 1500;
export const BANNER_HEIGHT = 500;
export const BANNER_MAX_CHARS = 400_000;

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export type BannerCheck = { ok: true; mime: string } | { ok: false; error: string };

export function checkBanner(v: unknown): BannerCheck {
    if (typeof v !== 'string' || !v) return { ok: false, error: 'Choose an image.' };
    if (v.length > BANNER_MAX_CHARS) return { ok: false, error: 'That image is too large. Try a smaller one.' };
    const m = v.match(DATA_URL);
    if (!m) return { ok: false, error: 'Use a JPEG, PNG or WebP image.' };
    if (m[2].length % 4 !== 0) return { ok: false, error: 'That image could not be read.' };
    return { ok: true, mime: `image/${m[1]}` };
}

export function bannerBytes(v: string): { mime: string; base64: string } | null {
    const m = v.match(DATA_URL);
    return m ? { mime: `image/${m[1]}`, base64: m[2] } : null;
}

export function bannerUrl(handle: string, updatedAt: string | number | null | undefined): string {
    const v = typeof updatedAt === 'number' ? updatedAt : Date.parse(String(updatedAt ?? '')) || 0;
    return `/api/public/banner/${encodeURIComponent(handle.toLowerCase())}${v ? `?v=${v}` : ''}`;
}

export function bannerCrop(w: number, h: number): { sx: number; sy: number; sw: number; sh: number } {
    const target = BANNER_WIDTH / BANNER_HEIGHT;
    if (!(w > 0) || !(h > 0)) return { sx: 0, sy: 0, sw: 0, sh: 0 };
    if (w / h > target) {
        const sw = Math.round(h * target);
        return { sx: Math.round((w - sw) / 2), sy: 0, sw, sh: h };
    }
    const sh = Math.round(w / target);
    return { sx: 0, sy: Math.round((h - sh) / 2), sw: w, sh };
}
