import { normHandle } from '@/lib/norm-handle';
import { hasDot } from '@/lib/handle-tld';
import { dotBotBase } from '@/lib/dot-bot-rules';

export const IMPERSONATION = [
    'attach-wallet', 'admin', 'administrator', 'support', 'help', 'helpdesk', 'security', 'root', 'system',
    'moderator', 'mod', 'staff', 'team', 'official', 'billing', 'payments', 'legal',
    'abuse', 'postmaster', 'webmaster', 'noreply', 'no-reply', 'notifications',
    'coingeek',
] as const;

const PLATFORM = [
    'bitsign', 'bit-sign', 'bchat', 'bitcoinchat', 'bitcoin-chat', 'b0ase',
    'bwalletx',
    'bwallet',
    'bitcoincorp', 'bitcoin-corp', 'thebitcoincorp',
    'bchatx', 'bspaces', 'bvault', 'btrust',
    'npg-x', 'npgred', 'bracer', 'bitcoinradio', 'kweg',
    'paymail',
    'bitcoin', 'bsv', 'btc', 'bitcoinsv', 'bitcoin-sv', 'satoshi', 'satoshinakamoto', 'nakamoto',
    'craigwright', 'drcraigwright', 'csw', 'nchain', 'bsvassociation', 'bsva', 'metanet', 'teranode',
    'handcash', 'relayx', 'twetch', 'centbee',
    'bnet', 'bms', 'bmessage', 'bmessagex', 'bitchat', 'bitchatx', 'bterminal', 'bterminalx',
    'bname', 'bnames', 'bnamex', 'bnamesx',
    'bmarketx', 'bmintx', 'bmailx', 'bdrivex', 'bvaultx', 'bwriterx', 'bsharesx', 'bjobsx',
    'bnewsx', 'bcalx', 'bphonex', 'bpicsx', 'bstorex', 'bvideox', 'badvertisingx',
    'bsocialx',
    'terrornode', 'faketoshi', 'calvinayre', 'bitcoinassociation', 'gorillapool', 'whatsonchain',
    'halfinney', 'szabo', 'jackdorsey', 'elonmusk',
    'apple', 'google', 'amazon', 'microsoft', 'tesla', 'twitter', 'meta', 'facebook', 'openai',
    'anthropic', 'claude', 'chatgpt', 'gpt',
    'trump', 'biden', 'president', 'king', 'queen', 'god', 'jesus',
    'bch', 'wallet', 'pay', 'bank',
    'money', 'cash', 'gold', 'news', 'shop', 'store', 'exchange', 'token', 'tokens', 'ai',
    'crypto', 'nft', 'dex',
    ...'abcdefghijklmnopqrstuvwxyz0123456789'.split(''),
] as const;

const ROUTE_SEGMENTS = [
    'api', 'call', 'callback', 'capture', 'claim', 'claim-trust', 'countersign', 'decline',
    'docs', 'download', 'embed', 'invest', 'invite', 'lookup', 'pricing', 'privacy', 'registers',
    'sign', 'signin', 'terms', 'user', 'verify', 'welcome',
    'delete-account',
    'company-workspace', 'company-preview', 'company-demo',
    'bads',
    'kyc', 'contract-demo',
    'plus',
    'crew',
    'articles', 'earnings',
    'studio',
    'features',
    'trending',
    'ticket', 'migrate', 'migrate-from-x', 'fwuit',
    'ask-b', 'agent-b', 'b-agent',
    'b',
    'bchat', 'bgitx', 'chat', 'contracts', 'discover', 'feed', 'home', 'people', 'room', 'tokenise',
    'wallet',
    'spaces',
    'calendar',
    'profile', 'bookmarks',
    'market',
    'lounge',
    'safety',
    'boost',
    'go',
] as const;

export const IDENTITY_PROVIDERS = [
    'gmail', 'google', 'x', 'twitter', 'github', 'gitlab', 'bitbucket', 'linkedin', 'reddit',
    'facebook', 'meta', 'instagram', 'threads', 'tiktok', 'youtube', 'discord', 'telegram',
    'whatsapp', 'signal', 'bluesky', 'nostr', 'apple', 'icloud', 'microsoft', 'outlook', 'hotmail',
    'live', 'yahoo', 'proton', 'protonmail', 'ebay', 'paypal', 'amazon', 'stripe', 'coinbase',
    'binance', 'metamask', 'phantom', 'handcash', 'twetch', 'treechat', 'relayx', 'yours',
    'centbee', 'simply-cash',
] as const;

const ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');

export const TWO_CHAR_HANDLES: readonly string[] = ALNUM.flatMap((a) => ALNUM.map((b) => a + b));

export const HARD_RESERVED: ReadonlySet<string> = new Set<string>([
    ...IDENTITY_PROVIDERS,
    ...ALNUM,
    ...TWO_CHAR_HANDLES,
]);

export const BGAMESX_ROOM_OPENER = 'bgamesx.system';
const SYSTEM_OPENERS = [BGAMESX_ROOM_OPENER] as const;

const TECHNICAL = [
    'null', 'undefined', 'true', 'false', 'nan', 'www', 'me', 'settings', 'login', 'logout',
    'signup', 'register', 'new', 'edit', 'delete', 'search', 'about', 'index',
] as const;

export const RESERVED_HANDLES: ReadonlySet<string> = new Set<string>([
    ...IMPERSONATION, ...PLATFORM, ...IDENTITY_PROVIDERS, ...ROUTE_SEGMENTS, ...TECHNICAL,
    ...TWO_CHAR_HANDLES, ...SYSTEM_OPENERS,
]);

/** Old handle -> current handle. The bChatX server holds the real list; a client needs none to render. */
export const HANDLE_ALIASES: ReadonlyMap<string, string> = new Map<string, string>([]);

export type HandleRoute =
    | { kind: 'alias'; to: string }
    | { kind: 'reserved'; handle: string }
    | { kind: 'invalid'; handle: string }
    | { kind: 'handle'; handle: string };

export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,29}$/;

export function resolveHandleRoute(raw: string): HandleRoute {
    const handle = normHandle(raw);

    const alias = HANDLE_ALIASES.get(handle);
    if (alias) return { kind: 'alias', to: alias };

    if (RESERVED_HANDLES.has(handle)) return { kind: 'reserved', handle };

    const botBase = dotBotBase(handle);
    if (botBase) {
        if (RESERVED_HANDLES.has(botBase) || HANDLE_ALIASES.has(botBase)) return { kind: 'reserved', handle };
        return { kind: 'handle', handle };
    }

    if (!HANDLE_PATTERN.test(handle)) return { kind: 'invalid', handle };

    return { kind: 'handle', handle };
}

export const RESERVED_NUMBERED = /^bwallet0(0[0-9][1-9]|0[1-9]0|100)$/;

export function isReservedHandle(raw: string): boolean {
    const handle = normHandle(raw);
    if (hasDot(raw)) return true;
    return RESERVED_HANDLES.has(handle) || HANDLE_ALIASES.has(handle) || RESERVED_NUMBERED.test(handle);
}
