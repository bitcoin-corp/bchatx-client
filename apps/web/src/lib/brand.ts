import { brandIdForHost, type BrandId } from '@/lib/app-hosts';
import { skinForHost, type Skin } from '@/lib/skins';

export type BchatxPalette = 'mono' | 'gold' | 'mixed' | 'bwx';
export const BCHATX_PALETTE: BchatxPalette = 'bwx';

export type BchatxSurface = 'mono' | 'gold' | 'bwx';
export type BchatxSection = 'chrome' | 'hero' | 'spaces' | 'rooms' | 'steps' | 'footer';

const MIXED: Record<BchatxSection, BchatxSurface> = {
    chrome: 'gold', hero: 'mono', spaces: 'gold', rooms: 'gold', steps: 'mono', footer: 'gold',
};

export function bchatxSurface(section: BchatxSection, palette: BchatxPalette = BCHATX_PALETTE): BchatxSurface {
    return palette === 'mixed' ? MIXED[section] : palette;
}

export interface BrandTokens {
    bg: string;
    ink: string;
    muted: string;
    card: string;
    edge: string;
    accent: string;
    accentInk: string;
    logoB: string;
    logoX: string;
    live: string;
    accentHover: string;
    bar: string;
    barEdge: string;
}

export const BCHATX_TOKENS: Record<BchatxSurface, BrandTokens> = {
    mono: {
        bg: '#000000', ink: '#f6f5f1', muted: '#a3a19a', card: '#0e0f12', edge: '#24262c',
        accent: '#F5B800', accentInk: '#000000', logoB: '#ffffff', logoX: '#F5B800', live: '#ff5a5a',
        accentHover: '#FFD24D', bar: '#000000', barEdge: '#24262c',
    },
    gold: {
        bg: '#F5B800', ink: '#0b0b0b', muted: '#4a3b05', card: '#FFD24D', edge: 'rgba(0,0,0,0.14)',
        accent: '#000000', accentInk: '#F5B800', logoB: '#000000', logoX: '#000000', live: '#8a0000',
        accentHover: '#1a1a1a', bar: '#F5B800', barEdge: 'rgba(0,0,0,0.14)',
    },
    bwx: {
        bg: '#000000', ink: '#F2F2F0', muted: '#98A2B3', card: '#17191E', edge: '#2b2f36',
        accent: '#FFD24D', accentInk: '#010101', logoB: '#F2F2F0', logoX: '#FFD24D', live: '#F97066',
        accentHover: '#F5B800', bar: '#0A0B0D', barEdge: '#1C1C1E',
    },
};

export function brandCssVars(t: BrandTokens): Record<string, string> {
    return {
        '--brand-bg': t.bg, '--brand-ink': t.ink, '--brand-muted': t.muted, '--brand-card': t.card,
        '--brand-edge': t.edge, '--brand-accent': t.accent, '--brand-accent-ink': t.accentInk,
        '--brand-logo-b': t.logoB, '--brand-logo-x': t.logoX, '--brand-live': t.live,
        '--brand-accent-hover': t.accentHover, '--brand-bar': t.bar, '--brand-bar-edge': t.barEdge,
    };
}

export interface Brand {
    id: BrandId;
    tokens: BrandTokens | null;
    themeColor: string;
    name: string;
    title: string;
    description: string;
    icon: string;
    appleIcon: string;
    ogImage: string;
    siteName: string;
    isBchat: boolean;
    host: string;
    skin: Skin | null;
}

const BIT_SIGN: Brand = {
    id: 'bitsign',
    tokens: null,
    themeColor: '#050505',
    name: 'bit-sign',
    title: 'Bit-Sign — Document Signing on Bitcoin',
    description: 'Sign documents with blockchain-verified proof. Fast, secure, and permanent.',
    icon: '/icon.svg',
    appleIcon: '/apple-touch-icon.png',
    ogImage: '/bit-sign-online.jpg',
    siteName: 'Bit-Sign',
    isBchat: false,
    host: 'bit-sign.online',
    skin: null,
};

const BCHAT: Brand = {
    id: 'bchat',
    tokens: null,
    themeColor: '#050505',
    name: 'bChat',
    title: 'bChat — tokenised chatrooms that sign and settle',
    description:
        'Chat, agree, sign, and hold a share of what you build together. Contracts and their tokens, in the room where they were agreed.',
    icon: '/bchat-icon.svg',
    appleIcon: '/bchat-apple-touch-icon.png',
    ogImage: '/bchat-og.jpg?v=3',
    siteName: 'bChat',
    isBchat: true,
    host: 'bitcoinchat.online',
    skin: null,
};

const BCHATX: Brand = {
    id: 'bchatx',
    tokens: BCHATX_TOKENS[bchatxSurface('chrome')],
    themeColor: BCHATX_TOKENS[bchatxSurface('chrome')].bar,
    name: 'bChatX',
    title: 'bChatX — your bWalletX rooms, on the web',
    description: 'Every room and Space from your bWalletX wallet, in any browser. Sign in with bWalletX and pick up the conversation.',
    icon: '/bchatx-icon.svg',
    appleIcon: '/bchatx-apple-touch-icon.png',
    ogImage: '/api/og/bchatx?v=4',
    siteName: 'bChatX',
    isBchat: true,
    host: 'bchatx.com',
    skin: null,
};

export const ARTECHEX_TOKENS: BrandTokens = {
    bg: '#F4F1EA', ink: '#151311', muted: '#5c574f', card: '#FBFAF6', edge: 'rgba(21,19,17,0.12)',
    accent: '#002FA7', accentInk: '#FBFAF6', logoB: '#151311', logoX: '#002FA7', live: '#1F3BDB',
    accentHover: '#1F3BDB', bar: '#F4F1EA', barEdge: 'rgba(21,19,17,0.12)',
};

export const ARTECHEX_NIGHT = {
    bg: '#100F0E', card: '#181614', ink: '#EDE8DD', muted: '#A49E92', accent: '#8E9DFF',
    edge: 'rgba(237,232,221,0.11)', seal: '#1F3BDB',
} as const;

export const ARTECHEX_FOOTER = {
    software: 'Software by The Bitcoin Corporation',
    operator: 'Operated by The Bitcoin Corporation Ltd · company no. 16735102',
} as const;

export const ARTECHEX_SITE = 'https://artechex.com';

const ARTECHEX: Brand = {
    id: 'artechex',
    tokens: ARTECHEX_TOKENS,
    themeColor: ARTECHEX_TOKENS.bar,
    name: 'ArtechEx',
    title: 'ArtechEx rooms',
    description: 'A private room for each work: its certificate, provenance and condition reports, with agreements signed on the phone.',
    icon: '/artechex/favicon.svg',
    appleIcon: '/artechex/apple-touch-icon.png',
    ogImage: '/artechex/og.png?v=1',
    siteName: 'ArtechEx',
    isBchat: true,
    host: 'rooms.artechex.com',
    skin: null,
};

function skinnedBrand(skin: Skin): Brand {
    const c = skin.colours;
    return {
        ...BCHATX,
        tokens: {
            bg: c.bg, ink: c.ink, muted: c.muted, card: c.card, edge: c.edge,
            accent: c.accent, accentInk: c.accentInk, logoB: c.ink, logoX: c.accent, live: c.live,
            accentHover: c.accentHover, bar: c.bar, barEdge: c.barEdge,
        },
        themeColor: c.bar,
        name: skin.name,
        title: skin.title,
        description: skin.description,
        icon: skin.logo,
        appleIcon: skin.logo,
        ogImage: skin.ogImage,
        siteName: skin.name,
        host: skin.apex,
        skin,
    };
}

export function brandForHost(host: string | null | undefined): Brand {
    const skin = skinForHost(host);
    if (skin) return skinnedBrand(skin);
    const id = brandIdForHost(host);
    if (id === 'artechex') return ARTECHEX;
    return id === 'bchatx' ? BCHATX : id === 'bchat' ? BCHAT : BIT_SIGN;
}

export const DEFAULT_BRAND = BIT_SIGN;
