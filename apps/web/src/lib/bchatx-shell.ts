export type NavIcon =
    | 'home' | 'explore' | 'bell' | 'chat' | 'agent' | 'bookmark' | 'user' | 'more'
    | 'list' | 'people' | 'star' | 'chart' | 'article' | 'briefcase' | 'megaphone' | 'mic' | 'settings'
    | 'group' | 'shield' | 'contract' | 'bot' | 'download'
    | 'contacts' | 'wallet' | 'coins' | 'vault' | 'doc' | 'id' | 'register' | 'trust' | 'verify' | 'pen' | 'studio';

export interface ShellItem {
    key: string;
    label: string;
    href: string | null;
    icon: NavIcon;
    auth?: boolean;
    soon?: boolean;
    hint?: string;
    match?: string;
}

export const SIDE_NAV: readonly ShellItem[] = [
    { key: 'home', label: 'Home', href: '/feed', icon: 'home' },
    { key: 'explore', label: 'Explore', href: '/discover', icon: 'explore' },
    { key: 'notifications', label: 'Notifications', href: '/notifications', icon: 'bell', auth: true },
    { key: 'chat', label: 'Chat', href: '/chat', icon: 'chat' },
    { key: 'pen', label: 'Contracts', href: '/contracts/mine', icon: 'pen', match: '/contracts' },
    { key: 'spaces', label: 'Spaces', href: '/spaces', icon: 'mic' },
    { key: 'bookmarks', label: 'Bookmarks', href: '/bookmarks', icon: 'bookmark', auth: true },
    { key: 'articles', label: 'Articles', href: '/articles', icon: 'article' },
    { key: 'studio', label: 'Creator Studio', href: '/studio', icon: 'studio' },
    { key: 'plus', label: 'Plus', href: '/plus', icon: 'star', hint: 'Support bChatX from a bWalletX pot' },
    { key: 'profile', label: 'Profile', href: '/profile', icon: 'user', auth: true },
];

export const BCHATX_CALL_EVENT = 'bchatx:open-calls';

export const MORE_MENU: readonly ShellItem[] = [
    { key: 'communities', label: 'Communities', href: '/chat?tab=rooms', icon: 'people', hint: 'Rooms' },
    { key: 'new-group', label: 'New group', href: '/chat?new=group', icon: 'group', auth: true },
    { key: 'contacts', label: 'Contacts', href: '/people?tab=contacts', icon: 'contacts', auth: true },
    { key: 'earnings', label: 'Earnings', href: '/earnings', icon: 'chart', auth: true, hint: 'Tips and paid likes you received' },
    { key: 'wallet', label: 'Wallet', href: '/wallet', icon: 'wallet', auth: true },
    { key: 'holdings', label: 'Holdings', href: '/user/holdings', icon: 'coins', auth: true },
    { key: 'agents', label: 'My Agents', href: '/user/agents', icon: 'bot', auth: true },
    { key: 'settings', label: 'Settings and privacy', href: '/settings', icon: 'settings', auth: true },
    { key: 'accounts', label: 'Your accounts', href: '/user/account/security', icon: 'shield', auth: true },
    { key: 'download', label: 'Download the app', href: '/download', icon: 'download' },
];

export const SIGN_MENU: readonly ShellItem[] = [
    { key: 'vault', label: 'bSignX Vault', href: '/contracts/mine', icon: 'vault', auth: true },
    { key: 'documents', label: 'Documents', href: '/user/documents', icon: 'doc', auth: true },
    { key: 'contracts', label: 'Contracts', href: '/contracts', icon: 'contract' },
    { key: 'identity', label: 'Identity', href: '/user/identity', icon: 'id', auth: true },
    { key: 'registers', label: 'Registers', href: '/registers', icon: 'register' },
    { key: 'bit-trust', label: 'Bit Trust', href: '/user/bit-trust', icon: 'trust', auth: true },
    { key: 'verify', label: 'Verify', href: '/verify', icon: 'verify', hint: 'Check a signed document' },
];

export function visibleItems(items: readonly ShellItem[], signedIn: boolean): ShellItem[] {
    return items.filter((it) => signedIn || !it.auth);
}

export function itemHref(item: ShellItem, signedIn: boolean): string | null {
    if (item.soon || !item.href) return null;
    if (item.auth && !signedIn) return `/signin?returnTo=${encodeURIComponent(item.href)}`;
    return item.href;
}

export function activeNavKey(pathname: string | null | undefined, items: readonly ShellItem[] = SIDE_NAV): string {
    const p = (pathname || '/').split('?')[0];
    let best = '';
    let bestLen = -1;
    for (const it of items) {
        if (!it.href) continue;
        const h = (it.match ?? it.href).split('?')[0];
        if ((p === h || p.startsWith(`${h}/`)) && h.length > bestLen) { best = it.key; bestLen = h.length; }
    }
    return best;
}

const CENTRE_ROUTES = ['/feed', '/articles', '/studio', '/earnings', '/spaces', '/discover', '/people', '/profile', '/u', '/k', '/settings', '/bookmarks', '/notifications'];

export function shellColumnsFor(pathname: string | null | undefined): { centre: boolean; rail: boolean } {
    const p = (pathname || '/').split('?')[0];
    const support = (p === '/support' || p.startsWith('/support/')) && !(p === '/support/staff' || p.startsWith('/support/staff/'));
    const centre = p === '/' || support || CENTRE_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
    const rail = centre && !(p === '/spaces' || p.startsWith('/spaces/'));
    return { centre, rail };
}

export const COMPACT_MENU_ROUTES = ['/b', '/ask-b', '/agent-b', '/b-agent', '/bchat', '/chat'] as const;

export function shellMenuFor(pathname: string | null | undefined): { compactMenu: boolean } {
    const p = (pathname || '/').split('?')[0];
    return { compactMenu: COMPACT_MENU_ROUTES.some((r) => p === r || p.startsWith(`${r}/`)) };
}

export const LS_MENU_EXPANDED = 'bchatx.menu.expanded';

export function effectiveCompact(compactRoute: boolean, expandedPref: boolean): boolean {
    return compactRoute && !expandedPref;
}

export function menuShowsBrand(pathname: string | null | undefined): boolean {
    void pathname;
    return false;
}

export interface RailSpaceInput {
    always_open?: boolean;
    ticker: string;
    title: string;
    host: string;
    host_avatar: string | null;
    speakers: number;
    listeners: number;
    listen_url: string;
    gated: boolean;
    host_name?: string | null;
    cover?: string | null;
    stage?: { handle: string; avatar: string | null }[];
    recording?: { active: boolean; started_at: string | null };
}

export interface RailRow {
    key: string;
    host: string;
    hostAvatar: string | null;
    verb: 'is hosting';
    title: string;
    href: string;
    gated: boolean;
    discs: number;
    more: number;
    hostName: string;
    hostTag: string;
    cover: string | null;
    stagePics: (string | null)[];
    present: number;
    alwaysOpen: boolean;
    rec?: { started_at: string | null };
}

export function railRows(cards: readonly RailSpaceInput[], limit = 3): RailRow[] {
    return cards.slice(0, Math.max(0, limit)).map((c) => {
        const present = Math.max(0, (c.speakers | 0) + (c.listeners | 0));
        const discs = Math.min(3, Math.max(1, present));
        return {
            key: c.ticker,
            host: c.host,
            hostAvatar: c.host_avatar,
            verb: 'is hosting',
            title: c.title,
            href: c.listen_url,
            gated: c.gated,
            discs,
            more: Math.max(0, present - discs),
            hostName: c.host_name || `$${c.host}`,
            hostTag: c.host_name ? `$${c.host}` : '',
            cover: c.cover ?? null,
            stagePics: (c.stage ?? []).filter((p) => p.handle.toLowerCase() !== c.host.toLowerCase()).slice(0, 2).map((p) => p.avatar),
            present,
            alwaysOpen: !!c.always_open,
            ...(c.recording?.active ? { rec: { started_at: c.recording.started_at ?? null } } : {}),
        };
    });
}

export function plusLabel(n: number): string {
    if (n <= 0) return '';
    if (n < 1000) return `+${n}`;
    const k = n / 1000;
    return `+${k >= 10 ? Math.round(k) : Math.round(k * 10) / 10}K`;
}

export function railEmptyState(canStart: boolean, hint: string | null = null): { text: string; cta: string | null; hint: string | null } {
    return { text: 'No Spaces are live right now.', cta: canStart ? 'Start a Space' : null, hint: canStart ? null : hint };
}

export function truncateKey(key: string | null | undefined, head = 6, tail = 4): string {
    const k = (key || '').trim();
    if (k.length <= head + tail + 1) return k;
    return `${k.slice(0, head)}…${k.slice(-tail)}`;
}

export function joinedLabel(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `Joined ${d.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
}

export function countLabel(n: number | null | undefined): string {
    if (n == null || !Number.isFinite(n)) return '—';
    if (n < 10_000) return String(n);
    if (n < 1_000_000) return `${Math.round(n / 100) / 10}K`.replace('.0K', 'K');
    return `${Math.round(n / 100_000) / 10}M`.replace('.0M', 'M');
}

export const PROFILE_TABS = [
    { key: 'posts', label: 'Posts' },
    { key: 'replies', label: 'Replies' },
    { key: 'likes', label: 'Likes' },
    { key: 'media', label: 'Media' },
] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number]['key'];

export function profileTabOf(raw: string | null | undefined): ProfileTab {
    return (PROFILE_TABS.find((t) => t.key === raw)?.key ?? 'posts');
}

export function feedKindForTab(tab: ProfileTab): 'post' | 'reply' | 'like' | null {
    return tab === 'posts' ? 'post' : tab === 'replies' ? 'reply' : tab === 'likes' ? 'like' : null;
}

export type DefaultFeed = 'for-you' | 'latest' | 'following';
export interface ShellPrefs {
    notifications: boolean;
    disableAutoplay: boolean;
    oneClickPay: boolean;
    postToX: boolean;
    includeLinksOnX: boolean;
    defaultFeed: DefaultFeed;
}
export const SHELL_PREF_KEYS: Record<keyof ShellPrefs, string> = {
    notifications: 'bchatx.notifications',
    disableAutoplay: 'bchatx.disableAutoplay',
    oneClickPay: 'bchatx.oneClickPay',
    postToX: 'bchatx.postToX',
    includeLinksOnX: 'bchatx.includeLinksOnX',
    defaultFeed: 'bchatx.defaultFeed',
};
export const DEFAULT_SHELL_PREFS: ShellPrefs = {
    notifications: true,
    disableAutoplay: false,
    oneClickPay: false,
    postToX: false,
    includeLinksOnX: true,
    defaultFeed: 'for-you',
};
export const DEFAULT_FEEDS: ReadonlyArray<{ key: DefaultFeed; label: string }> = [
    { key: 'for-you', label: 'For you' },
    { key: 'latest', label: 'Latest' },
    { key: 'following', label: 'Following' },
];

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function loadShellPrefs(storage: Store | null | undefined): ShellPrefs {
    const out: ShellPrefs = { ...DEFAULT_SHELL_PREFS };
    if (!storage) return out;
    const bool = (k: keyof ShellPrefs, d: boolean) => {
        try { const v = storage.getItem(SHELL_PREF_KEYS[k]); return v === '1' ? true : v === '0' ? false : d; } catch { return d; }
    };
    out.notifications = bool('notifications', out.notifications);
    out.disableAutoplay = bool('disableAutoplay', out.disableAutoplay);
    out.oneClickPay = bool('oneClickPay', out.oneClickPay);
    out.postToX = bool('postToX', out.postToX);
    out.includeLinksOnX = bool('includeLinksOnX', out.includeLinksOnX);
    try {
        const f = storage.getItem(SHELL_PREF_KEYS.defaultFeed);
        if (f && DEFAULT_FEEDS.some((x) => x.key === f)) out.defaultFeed = f as DefaultFeed;
    } catch {  }
    return out;
}

export function saveShellPref<K extends keyof ShellPrefs>(storage: Store | null | undefined, k: K, v: ShellPrefs[K]): boolean {
    if (!storage) return false;
    try {
        storage.setItem(SHELL_PREF_KEYS[k], typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
        return true;
    } catch { return false; }
}

export interface SettingsSection { key: string; title: string; storage: 'server' | 'browser' | 'link' | 'soon' }

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
    { key: 'subscriptions', title: 'Subscriptions', storage: 'server' },
    { key: 'analytics', title: 'Analytics', storage: 'soon' },
    { key: 'account', title: 'Account', storage: 'server' },
    { key: 'connections', title: 'Connections', storage: 'browser' },
    { key: 'notifications', title: 'Notifications', storage: 'browser' },
    { key: 'playback', title: 'Playback', storage: 'browser' },
    { key: 'payments', title: 'Payments', storage: 'browser' },
    { key: 'feed', title: 'Feed', storage: 'browser' },
    { key: 'language', title: 'Language', storage: 'browser' },
    { key: 'privacy', title: 'Bookmarks, blocks and mutes', storage: 'server' },
    { key: 'legal', title: 'Legal', storage: 'link' },
];

export function moreMaxHeight(buttonTop: number, navH = 0): number {
    return Math.max(160, Math.floor(buttonTop - navH - 16));
}
