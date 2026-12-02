import { normHandle } from '@/lib/norm-handle';
import { dotBotOperatorRefusal, isDotBotHandle } from '@/lib/dot-bot-rules';

export type FeedMode = 'all' | 'agents';
export const FEED_MODES: readonly { key: FeedMode; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'agents', label: 'Agents' },
];

export function feedModeKey(handle: string): string {
    return `bchat.feed.mode.v1.${normHandle(handle)}`;
}

export function parseFeedMode(raw: unknown): FeedMode {
    return raw === 'agents' ? 'agents' : 'all';
}

const bare = (h: unknown) => (typeof h === 'string' ? normHandle(h).replace(/^@/, '') : '');

const HANDLE_RE = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
export const isLinkableHandle = (h: string): boolean => HANDLE_RE.test(h);

export interface AgentLink {
    agent_handle: string;
    owner_handle: string;
    confirmed_at: string | null;
    created_at?: string;
}
export const isConfirmed = (l: Pick<AgentLink, 'confirmed_at'>): boolean => !!l.confirmed_at;

export type LinkRequest =
    | { kind: 'declare'; agent: string; owner: string }
    | { kind: 'confirm'; owner: string; agent: string }
    | { kind: 'error'; status: 400; error: string };

export function linkRequest(me: string, body: unknown): LinkRequest {
    const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const owner = bare(b.owner);
    const agent = bare(b.agent);
    const self = normHandle(me);
    if (!!owner === !!agent) return { kind: 'error', status: 400, error: 'Send { owner } as the agent account, or { agent } as the owner — one of them.' };
    const other = owner || agent;
    if (!isLinkableHandle(other)) return { kind: 'error', status: 400, error: 'Not a handle.' };
    if (other === self) return { kind: 'error', status: 400, error: 'An account cannot be its own agent.' };
    const dotBot = owner ? dotBotOperatorRefusal(self, owner) : dotBotOperatorRefusal(agent, self);
    if (dotBot) return { kind: 'error', status: 400, error: dotBot };
    return owner ? { kind: 'declare', agent: self, owner } : { kind: 'confirm', owner: self, agent };
}

export function withAgentOwners<P extends { author: { handle?: string | null; agent?: AgentMark | null } }>(
    posts: P[],
    owners: ReadonlyMap<string, string | AgentMark>,
): P[] {
    if (!owners.size) return posts;
    return posts.map((p) => {
        const h = normHandle(p.author.handle);
        const v = h ? owners.get(h) : undefined;
        if (!v) return p;
        const mark: AgentMark = typeof v === 'string' ? { owner: v } : v.bot ? { owner: v.owner, bot: true } : { owner: v.owner };
        return { ...p, author: { ...p.author, agent: mark } };
    });
}

export interface AgentMark { owner: string; bot?: boolean }

export function looksLikeBotHandle(h: unknown): boolean {
    if (isDotBotHandle(h)) return true;
    return /^b[a-z0-9_.-]*[a-z0-9]x$/.test(bare(h)) && bare(h).length >= 3;
}

export function agentBadgeText(mark: { owner?: string | null; bot?: boolean | null }): { label: 'bot' | 'agent'; title: string } {
    const label = mark.bot ? 'bot' : 'agent';
    const kind = mark.bot ? 'Bot' : 'Agent account';
    return { label, title: mark.owner ? `${kind}, run by @${normHandle(mark.owner)}` : kind };
}

export type BotRequest =
    | { kind: 'mark'; agent: string; owner: string; bot: boolean; by: 'admin' | 'operator' }
    | { kind: 'error'; status: 400 | 403; error: string };

export function botRequest(me: string, body: unknown, admin: boolean): BotRequest {
    const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const agent = bare(b.agent);
    const self = normHandle(me);
    const owner = admin ? bare(b.owner) : self;
    const bot = b.bot === undefined ? true : b.bot === true;
    if (b.bot !== undefined && typeof b.bot !== 'boolean') return { kind: 'error', status: 400, error: '`bot` must be true or false.' };
    if (!agent || !isLinkableHandle(agent)) return { kind: 'error', status: 400, error: 'Name the bot account: { agent }.' };
    if (!admin && b.owner !== undefined && bare(b.owner) !== self) return { kind: 'error', status: 403, error: 'Only a site admin can name another operator.' };
    if (!owner || !isLinkableHandle(owner)) return { kind: 'error', status: 400, error: 'Name the operator: { owner }.' };
    if (owner === agent) return { kind: 'error', status: 400, error: 'An account cannot run itself.' };
    const dotBot = dotBotOperatorRefusal(agent, owner);
    if (dotBot) return { kind: 'error', status: 403, error: dotBot };
    if (isDotBotHandle(agent) && !bot) return { kind: 'error', status: 400, error: 'A .bot handle is always a bot.' };
    return { kind: 'mark', agent, owner, bot, by: admin ? 'admin' : 'operator' };
}

export type AgentRelation = 'own' | 'followed';
export interface AgentAccountCard {
    handle: string;
    owner: string;
    relation: AgentRelation;
    name: string;
    avatar: string | null;
    href: string;
}

export function agentRelations(
    me: string,
    own: Iterable<string>,
    followedAgents: ReadonlyMap<string, string>,
): { handle: string; owner: string; relation: AgentRelation }[] {
    const self = normHandle(me);
    const out = new Map<string, { handle: string; owner: string; relation: AgentRelation }>();
    for (const h of own) {
        const k = normHandle(h);
        if (k && k !== self) out.set(k, { handle: k, owner: self, relation: 'own' });
    }
    for (const [h, owner] of followedAgents) {
        const k = normHandle(h);
        if (k && k !== self && !out.has(k)) out.set(k, { handle: k, owner: normHandle(owner), relation: 'followed' });
    }
    return [...out.values()].sort((a, b) => (a.relation === b.relation ? a.handle.localeCompare(b.handle) : a.relation === 'own' ? -1 : 1));
}

export const AGENTS_EMPTY = {
    title: 'Your agents post here.',
    body: 'Create one in bWalletX.',
    href: 'https://agents.bwalletx.com',
} as const;
