export type BrandTheme = 'vexvoid' | 'npg' | 'fwuit' | 'scammers';
export type BrandStage = { url: string; title: string; theme?: BrandTheme; room?: string; fill?: boolean };

const VEXVOID: BrandStage = { url: 'https://www.vexvoid.com/stage', title: 'V3XV0ID · visual study', theme: 'vexvoid', room: 'VEXVOID' };
const NPG: BrandStage = { url: 'https://www.ninjapunkgirls.com/stage', title: 'NINJA PUNK GIRLS · live', theme: 'npg', room: 'NPG' };
const SCAMMERS: BrandStage = { url: 'https://scammerscartel.com/stage', title: 'Scammers Battle Arena', theme: 'scammers', room: 'SCAMMERS', fill: true };

export const BRAND_STAGES: { rooms: Record<string, BrandStage>; users: Record<string, BrandStage> } = {
    rooms: { VEXVOID, NPG, SCAMMERS },
    users: { vexvoid: VEXVOID, ninjapunkgirls: NPG, npg: NPG, scammers: SCAMMERS, scammerscartel: SCAMMERS },
};

function withOverride(key: string, stage: BrandStage | undefined): BrandStage | null {
    if (!stage) return null;
    if (process.env.NODE_ENV !== 'production') {
        const o = process.env[`NEXT_PUBLIC_STAGE_OVERRIDE_${key.toUpperCase()}`];
        if (o && /^https?:\/\//.test(o)) return { ...stage, url: o };
    }
    return stage;
}

export const roomStage = (ticker: string) => withOverride(ticker, BRAND_STAGES.rooms[ticker.toUpperCase()]);
export const userStage = (handle: string) => withOverride(handle, BRAND_STAGES.users[handle.toLowerCase()]);

export function stageOrigins(): string[] {
    const all = [...Object.values(BRAND_STAGES.rooms), ...Object.values(BRAND_STAGES.users)];
    return [...new Set(all.map((s) => new URL(s.url).origin))];
}
