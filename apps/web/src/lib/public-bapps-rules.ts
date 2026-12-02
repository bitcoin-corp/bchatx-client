import { bavatarSrc } from '@/lib/bavatar/url';
import { bannerUrl } from '@/lib/profile-banner';

export const BCHATX_ORIGIN = 'https://www.bchatx.com';

export const BAPPS_CORS_ORIGINS: ReadonlySet<string> = new Set(['https://web.bwalletx.com', 'https://desktop.bwalletx.com']);

export const BAPPS_CACHE = 'public, s-maxage=300, stale-while-revalidate=3600';

export const BAPP_COLORS: Readonly<Record<string, string>> = {
    bmovies: '#E5484D',
    ffnews: '#30A46C',
    bmusic: '#3E8BFF',
    bradio: '#F76B15',
    bgame: '#8E4EC6',
    b3d: '#12A594',
    bbooks: '#A18072',
    writer: '#E2B6FF',
    bmail: '#0090FF',
    bsocial: '#D6409F',
    bphotos: '#FFB224',
    bpaint: '#FF8DCC',
    bdrive: '#7CE2FE',
    bsheets: '#46A758',
    bcal: '#FF6369',
    bmaps: '#5BB98B',
    bjobs: '#978365',
    bedu: '#86EAD4',
    bexchange: '#FFE629',
    bmarket: '#F1A10D',
    bdns: '#9E8CFC',
    bfile: '#8DA4EF',
    bidentity: '#BF7AF0',
    bbrowser: '#3DB9CF',
    bitcoincode: '#99D52A',
    bitcoinos: '#C2C2C2',
};

export function bappColor(slug: string): string | null {
    const c = Object.prototype.hasOwnProperty.call(BAPP_COLORS, slug) ? BAPP_COLORS[slug] : null;
    return c && /^#[0-9a-f]{6}$/i.test(c) ? c : null;
}

export interface Bapp {
    slug: string;
    name: string;
    url: string;
    avatar: string;
    banner: string | null;
    bio: string;
    hasPosts: boolean;
    color: string | null;
}

export interface ProfileRow { handle: string; bio: string | null; banner_at: string | null }

export function selectBrandRows(rows: readonly ProfileRow[], activeHandles: ReadonlySet<string>): (ProfileRow & { bio: string })[] {
    const seen = new Set<string>();
    const out: (ProfileRow & { bio: string })[] = [];
    for (const r of rows) {
        const h = (r.handle ?? '').trim().toLowerCase();
        const bio = (r.bio ?? '').trim();
        if (!h || !bio || seen.has(h) || !activeHandles.has(h)) continue;
        seen.add(h);
        out.push({ ...r, handle: h, bio });
    }
    return out.sort((a, b) => a.handle.localeCompare(b.handle));
}

const abs = (u: string) => (/^https:\/\//i.test(u) ? u : u.startsWith('/') ? `${BCHATX_ORIGIN}${u}` : null);

export function toBapp(
    row: ProfileRow & { bio: string },
    extra: { name?: string | null; avatar?: string | null; hasPosts: boolean },
): Bapp {
    const slug = row.handle;
    const own = extra.avatar ? abs(extra.avatar) : null;
    return {
        slug,
        name: (extra.name ?? '').trim() || slug,
        url: `${BCHATX_ORIGIN}/u/${encodeURIComponent(slug)}`,
        avatar: own ?? `${BCHATX_ORIGIN}${bavatarSrc(slug)}`,
        banner: row.banner_at ? `${BCHATX_ORIGIN}${bannerUrl(slug, row.banner_at)}` : null,
        bio: row.bio,
        hasPosts: extra.hasPosts,
        color: bappColor(slug),
    };
}

export function bappsCors(origin: string | null | undefined): Record<string, string> {
    const o = origin ?? '';
    return BAPPS_CORS_ORIGINS.has(o)
        ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, OPTIONS', Vary: 'Origin' }
        : { Vary: 'Origin' };
}
