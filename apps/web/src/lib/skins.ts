export interface SkinColours {
    bg: string;
    ink: string;
    muted: string;
    card: string;
    edge: string;
    accent: string;
    accentInk: string;
    accentHover: string;
    accent2: string;
    live: string;
    bar: string;
    barEdge: string;
}

export interface Skin {
    id: string;
    hosts: readonly string[];
    apex: string;
    name: string;
    title: string;
    description: string;
    logo: string;
    ogImage: string;
    hero: { video: string; poster: string };
    banner?: { webp: string; jpg: string; width: number; height: number; alt: string };
    colours: SkinColours;
    scanlines: boolean;
    room: string;
    space: string;
    token: { symbol: string; label: string; href: string; gate: string };
    links: readonly { label: string; href: string }[];
    merch?: { image: string; label: string };
    checklist: readonly { label: string; live: boolean }[];
}

/**
 * Community skins: a partner domain served by bChatX with its own look. The hosted bChatX app keeps
 * the list; this client always renders plain bChatX, so it ships none.
 */
export const SKINS: readonly Skin[] = [];

function norm(host: string | null | undefined): string {
    return (host || '').toLowerCase().split(':')[0].trim();
}

export function skinForHost(host: string | null | undefined): Skin | null {
    const h = norm(host);
    if (!h) return null;
    return SKINS.find((s) => s.hosts.includes(h)) ?? null;
}

export const SKIN_APEXES: readonly string[] = SKINS.map((s) => s.apex);

export function skinCssVars(s: Skin): Record<string, string> {
    return {
        '--skin-logo': `url("${s.logo}")`,
        '--skin-accent-2': s.colours.accent2,
    };
}
