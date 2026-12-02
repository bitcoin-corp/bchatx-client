export interface RoomLook {
    v: 2;
    name: string;
    mode: 'dark' | 'light';
    accent: string;
    accentHi: string;
    bg: string;
    surface: string;
    text: string;
    logo?: string;
    roomArt?: string;
    emoji?: string;
}

export const LOOK_MAX_BYTES = 2048;
const KEYS = new Set(['v', 'name', 'mode', 'accent', 'accentHi', 'bg', 'surface', 'text', 'logo', 'roomArt', 'emoji']);
const EMOJI = /^(?=.*\p{Extended_Pictographic})[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Emoji_Component}\u200D\uFE0F]{1,16}$/u;
const HEX = /^#[0-9a-fA-F]{6}$/;
const NAME = /^[\p{L}\p{N} ]{1,32}$/u;

function luminance(hex: string): number {
    const n = parseInt(hex.slice(1), 16);
    const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

export function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

export function siteOrigin(site: unknown): string | null {
    if (typeof site !== 'string' || !site.trim()) return null;
    try {
        const u = new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`);
        return u.protocol === 'https:' && !u.username && !u.password ? u.origin : null;
    } catch {
        return null;
    }
}

function imageUrl(raw: unknown, origin: string | null): string | null {
    if (typeof raw !== 'string' || !raw || raw.length > 512 || /[\s\\]/.test(raw) || !origin) return null;
    try {
        const u = new URL(raw);
        if (u.protocol !== 'https:' || u.username || u.password || u.origin !== origin) return null;
        return u.href;
    } catch {
        return null;
    }
}

export type LookResult = { ok: true; look: RoomLook } | { ok: false; error: string };

export function parseRoomLook(v: unknown, site: unknown): LookResult {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, error: 'look must be an object' };
    let size: number;
    try {
        size = new TextEncoder().encode(JSON.stringify(v)).length;
    } catch {
        return { ok: false, error: 'look is not JSON' };
    }
    if (size > LOOK_MAX_BYTES) return { ok: false, error: `look is over ${LOOK_MAX_BYTES} bytes` };
    const t = v as Record<string, unknown>;
    const extra = Object.keys(t).filter((k) => !KEYS.has(k));
    if (extra.length) return { ok: false, error: `unknown key(s): ${extra.join(', ')}` };
    if (t.v !== 2) return { ok: false, error: 'v must be 2' };
    if (typeof t.name !== 'string' || !NAME.test(t.name) || !t.name.trim()) {
        return { ok: false, error: 'name must be 1-32 letters, digits and spaces' };
    }
    if (t.mode !== 'dark' && t.mode !== 'light') return { ok: false, error: 'mode must be dark or light' };
    for (const k of ['accent', 'accentHi', 'bg', 'surface', 'text'] as const) {
        if (typeof t[k] !== 'string' || !HEX.test(t[k] as string)) return { ok: false, error: `${k} must be #RRGGBB` };
    }
    const up = (k: string) => (t[k] as string).toUpperCase();
    const [accent, accentHi, bg, surface, text] = ['accent', 'accentHi', 'bg', 'surface', 'text'].map(up);
    if (contrast(text, bg) < 4.5) return { ok: false, error: 'text needs 4.5:1 contrast on bg' };
    if (contrast(text, surface) < 4.5) return { ok: false, error: 'text needs 4.5:1 contrast on surface' };
    if (contrast(accent, bg) < 3) return { ok: false, error: 'accent needs 3:1 contrast on bg' };
    const origin = siteOrigin(site);
    const look: RoomLook = { v: 2, name: t.name.trim(), mode: t.mode, accent, accentHi, bg, surface, text };
    for (const k of ['logo', 'roomArt'] as const) {
        if (t[k] === undefined) continue;
        const url = imageUrl(t[k], origin);
        if (!url) {
            return { ok: false, error: origin ? `${k} must be an https URL on ${origin}` : `${k} needs the room's metadata.site to be set first` };
        }
        look[k] = url;
    }
    if (t.emoji !== undefined) {
        if (typeof t.emoji !== 'string' || !EMOJI.test(t.emoji) || new TextEncoder().encode(t.emoji).length > 32) {
            return { ok: false, error: 'emoji must be a single emoji' };
        }
        look.emoji = t.emoji;
    }
    return { ok: true, look };
}

export function lookOf(metadata: unknown): RoomLook | null {
    const m = (metadata && typeof metadata === 'object' ? metadata : {}) as { look?: unknown; site?: unknown };
    if (m.look === undefined || m.look === null) return null;
    const r = parseRoomLook(m.look, m.site);
    return r.ok ? r.look : null;
}

export interface RoomBrand {
    look: RoomLook | null;
    banner: string | null;
    logo: string | null;
    site: string | null;
    emoji: string | null;
    vars: Record<string, string> | null;
}

function coverUrl(v: unknown): string | null {
    if (typeof v !== 'string') return null;
    if (/^[0-9a-f]{64}_\d+$/i.test(v)) return `https://ordfs.network/${v}`;
    try {
        const u = new URL(v);
        return u.protocol === 'https:' ? u.href : null;
    } catch {
        return null;
    }
}

export function lookCssVars(look: RoomLook): Record<string, string> {
    const accentInk = contrast('#000000', look.accent) >= contrast('#FFFFFF', look.accent) ? '#000000' : '#FFFFFF';
    return {
        '--brand-bg': look.bg,
        '--brand-card': look.surface,
        '--brand-ink': look.text,
        '--brand-accent': look.accent,
        '--brand-accent-hover': look.accentHi,
        '--brand-accent-ink': accentInk,
        '--brand-edge': `color-mix(in srgb, ${look.text} 16%, transparent)`,
        '--brand-muted': `color-mix(in srgb, ${look.text} 65%, ${look.bg})`,
        backgroundColor: look.bg,
        color: look.text,
        colorScheme: look.mode,
    };
}

export function roomBrandOf(metadata: unknown): RoomBrand {
    const m = (metadata && typeof metadata === 'object' ? metadata : {}) as { cover?: unknown; site?: unknown };
    const look = lookOf(metadata);
    return {
        look,
        banner: coverUrl(m.cover) ?? look?.roomArt ?? null,
        logo: look?.logo ?? null,
        site: siteOrigin(m.site),
        emoji: look?.emoji ?? null,
        vars: look ? lookCssVars(look) : null,
    };
}
