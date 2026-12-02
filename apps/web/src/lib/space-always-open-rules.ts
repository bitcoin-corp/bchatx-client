export const ALWAYS_OPEN_TICKERS: readonly string[] = ['LOUNGE'];

export function spaceAlwaysOpen(ticker: string | null | undefined, metadata: unknown): boolean {
    const flag = metadata && typeof metadata === 'object' ? (metadata as { space_always_open?: unknown }).space_always_open : undefined;
    if (flag === true) return true;
    if (flag === false) return false;
    const t = (ticker || '').trim().replace(/^\$/, '').toUpperCase();
    return ALWAYS_OPEN_TICKERS.includes(t);
}

export function alwaysOpenLine(here: number): string {
    const n = Number.isFinite(here) && here > 0 ? Math.floor(here) : 0;
    return `Open 24/7 · ${n} here`;
}

export function alwaysOpenHostName(roomName: string | null | undefined, ticker: string): string {
    const n = (roomName || '').trim();
    return n && n !== `$${ticker}` ? n : `$${ticker}`;
}

export function alwaysOpenHostLabel(roomHost: string | null | undefined, roomName: string | null | undefined, ticker: string): string {
    if ((roomHost || '').toLowerCase() === 'bwalletx') return 'bWalletX';
    return alwaysOpenHostName(roomName, ticker);
}

export const ALWAYS_HERE_TOOLTIP = 'Always here — never listening';
export const ALWAYS_HERE_LABEL = 'bWalletX agent · always here';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function alwaysHere(_roomHost?: string | null): { handle: string; kind: 'agent'; label: string }[] {
    return [{ handle: 'b', kind: 'agent', label: 'b' }];
}

export function alwaysOpenStage(alwaysOpen: boolean): boolean {
    return alwaysOpen;
}

export function endsOnLeave(v: { alwaysOpen: boolean; leaverIsHost: boolean; othersPresent: number }): boolean {
    if (v.alwaysOpen) return v.othersPresent <= 0;
    return v.leaverIsHost;
}

export const ALWAYS_OPEN_OG_VERSION = 'live1';

export function alwaysOpenOgTitle(ticker: string): string {
    const t = (ticker || '').trim().replace(/^\$/, '').toUpperCase();
    return `● LIVE · The $${t} Space — open 24/7 on bChatX`;
}

export function alwaysOpenOgDescription(hostName: string | null, host: string | null): string {
    const who = hostName && host && hostName !== `$${host}` ? `${hostName} ($${host})` : hostName || (host ? `$${host}` : null);
    return `${who ? `Hosted by ${who} · ` : ''}Open 24/7 · Join on bChatX`;
}

export function alwaysOpenOgCta(here: number | null): string {
    return here != null && Number.isFinite(here) ? alwaysOpenLine(here) : 'Open 24/7 · Join on bChatX';
}

export function alwaysOpenOgImage(origin: string, ticker: string): string {
    return `${origin}/api/og/space/${encodeURIComponent(ticker.replace(/^\$/, '').toLowerCase())}?v=${ALWAYS_OPEN_OG_VERSION}`;
}
