import { skinForHost } from '@/lib/skins';

export const BCHAT_HOSTS = (process.env.BCHAT_HOSTS || 'bitcoinchat.online,www.bitcoinchat.online')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export const BCHATX_HOSTS = (process.env.BCHATX_HOSTS || 'bchatx.com,www.bchatx.com,chat.bwalletx.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export const BMESSAGEX_HOSTS = (process.env.BMESSAGEX_HOSTS || 'bmessagex.com,www.bmessagex.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export const BSOCIALX_HOSTS = (process.env.BSOCIALX_HOSTS || 'bsocialx.com,www.bsocialx.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export const BGITX_HOSTS = (process.env.BGITX_HOSTS || 'bgitx.com,www.bgitx.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export const ARTECHEX_PRODUCTION_HOSTS = (process.env.ARTECHEX_HOSTS || 'rooms.artechex.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h && h !== 'artechex.com' && h !== 'www.artechex.com');
export const ARTECHEX_DEV_HOST = 'rooms.artechex.localhost';
export const ARTECHEX_HOSTS: readonly string[] = process.env.NODE_ENV === 'production'
    ? ARTECHEX_PRODUCTION_HOSTS
    : [...ARTECHEX_PRODUCTION_HOSTS, ARTECHEX_DEV_HOST];

export const COMPANY_WORKSPACE_PRODUCTION_HOSTS: Readonly<Record<string, string>> = Object.freeze({
    'b.artechex.com': 'artechex',
});
export const COMPANY_WORKSPACE_DEV_HOSTS: Readonly<Record<string, string>> = Object.freeze({
    'b.artechex.localhost': 'artechex',
});

export function companyIdForHost(host: string | null | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): string | null {
    const h = normaliseHost(host);
    if (!h) return null;
    if (Object.prototype.hasOwnProperty.call(COMPANY_WORKSPACE_PRODUCTION_HOSTS, h)) return COMPANY_WORKSPACE_PRODUCTION_HOSTS[h];
    if (nodeEnv !== 'production' && Object.prototype.hasOwnProperty.call(COMPANY_WORKSPACE_DEV_HOSTS, h)) return COMPANY_WORKSPACE_DEV_HOSTS[h];
    return null;
}

export function isCompanyWorkspaceHost(host: string | null | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
    return companyIdForHost(host, nodeEnv) !== null;
}

export function apexesOf(hosts: readonly string[]): string[] {
    return [...new Set(hosts.map((h) => h.replace(/^www\./, '')))];
}

export function handcashOffForHost(host: string | null | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
    return isArtechexHost(host) || isCompanyWorkspaceHost(host, nodeEnv);
}

export function handcashOffForRequest(request: { headers: { get(name: string): string | null } }): boolean {
    return handcashOffForHost(request.headers.get('host'));
}

export function normaliseHost(host: string | null | undefined): string {
    return (host || '').toLowerCase().split(':')[0].trim().replace(/\.$/, '');
}

export function isBchatHost(host: string | null | undefined): boolean {
    const h = normaliseHost(host);
    return BCHAT_HOSTS.includes(h) || BCHATX_HOSTS.includes(h) || skinForHost(h) !== null;
}

export function isBchatxHost(host: string | null | undefined): boolean {
    const h = normaliseHost(host);
    return BCHATX_HOSTS.includes(h) || skinForHost(h) !== null;
}

export function isBmessagexHost(host: string | null | undefined): boolean {
    return BMESSAGEX_HOSTS.includes(normaliseHost(host));
}

export function isBsocialxHost(host: string | null | undefined): boolean {
    return BSOCIALX_HOSTS.includes(normaliseHost(host));
}

export function isBgitxHost(host: string | null | undefined): boolean {
    return BGITX_HOSTS.includes(normaliseHost(host));
}

export function isArtechexHost(host: string | null | undefined): boolean {
    return ARTECHEX_HOSTS.includes(normaliseHost(host));
}

export type BrandId = 'bitsign' | 'bchat' | 'bchatx' | 'artechex';

export function brandIdForHost(host: string | null | undefined): BrandId {
    if (isArtechexHost(host)) return 'artechex';
    if (isBchatxHost(host)) return 'bchatx';
    return isBchatHost(host) ? 'bchat' : 'bitsign';
}

export function appForHost(host: string | null | undefined): 'default' | 'bchat' {
    return isBchatHost(host) ? 'bchat' : 'default';
}

export function bchatHomeRedirect(pathname: string, host: string | null | undefined, search = ''): string | null {
    if (!isBchatHost(host)) return null;
    const p = pathname.replace(/\/+$/, '') || '/';
    if (p !== '/home' && !p.startsWith('/home/')) return null;
    if (p === '/home/profile' || p.startsWith('/home/profile/')) return null;
    if (p === '/home' && search.replace(/^\?/, '') !== '') return null;
    return '/feed';
}

export const settingsHref = (isBchat: boolean) => (isBchat ? '/home?view=settings' : '/home');
