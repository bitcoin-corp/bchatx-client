import { foldHandle, BOT_TLD } from './handle-tld';
import { normHandle } from './norm-handle';

export const BASE_HANDLE_RE = /^[a-z0-9_-]{1,40}$/;
const DOT_BOT_RE = new RegExp(`^([a-z0-9_-]{1,40})\\.${BOT_TLD}$`);

const bare = (h: unknown) => foldHandle(h).replace(/^\$/, '');

export function isDotBotHandle(h: unknown): boolean {
    return DOT_BOT_RE.test(bare(h));
}

export function dotBotBase(h: unknown): string | null {
    const m = DOT_BOT_RE.exec(bare(h));
    return m ? m[1] : null;
}

export function dotBotFor(base: unknown): string | null {
    const b = bare(base);
    return BASE_HANDLE_RE.test(b) ? `${b}.${BOT_TLD}` : null;
}

export function isDisplayHandle(h: unknown): boolean {
    const s = typeof h === 'string' ? normHandle(h).replace(/^@/, '') : '';
    return BASE_HANDLE_RE.test(s) || DOT_BOT_RE.test(s);
}

export const dollarName = (h: string) => `$${normHandle(h).replace(/^@/, '')}`;

export function dotBotOperatorRefusal(agent: unknown, operator: unknown): string | null {
    const base = dotBotBase(agent);
    if (!base) return null;
    return base === bare(operator) ? null : `@${base}.bot belongs to @${base}. Only @${base} can run it.`;
}

export function humanBotClaimRefusal(h: unknown): string | null {
    return isDotBotHandle(h) ? 'A .bot handle is a bot, run by the account before the dot. It cannot be a person’s handle.' : null;
}

export type CreateBotRequest =
    | { kind: 'create'; bot: string; owner: string; by: 'admin' | 'operator' }
    | { kind: 'error'; status: 400 | 403; error: string };

export function createBotRequest(me: string, body: unknown, admin: boolean): CreateBotRequest {
    const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const self = bare(me);
    const named = b.owner === undefined ? self : bare(b.owner);
    if (named !== self && !admin) return { kind: 'error', status: 403, error: 'You can only create your own bot.' };
    if (isDotBotHandle(named)) return { kind: 'error', status: 400, error: 'A bot cannot have its own bot.' };
    const bot = dotBotFor(named);
    if (!bot) return { kind: 'error', status: 400, error: 'Your handle cannot have a .bot (it is not a normal handle).' };
    if (b.bot !== undefined && bare(b.bot) !== bot) return { kind: 'error', status: 403, error: `Your bot is @${bot}. Other .bot names belong to other people.` };
    return { kind: 'create', bot, owner: named, by: named === self ? 'operator' : 'admin' };
}

export function autoCreateBotsEnabled(env: Record<string, string | undefined> = process.env): boolean {
    return /^(1|true|yes|on)$/i.test((env.AUTO_CREATE_BOTS || '').trim());
}
