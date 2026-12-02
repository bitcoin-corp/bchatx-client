import { normHandle } from '@/lib/norm-handle';

export const AGENT_TLD = 'agent';
export const BOT_TLD = 'bot';
export const SYSTEM_TLDS: readonly string[] = [AGENT_TLD, BOT_TLD, 'x', 'gmail'];

const DOTS = /[.··․‧∙⋅・。﹒．｡･˙܁܂⸳]/;
const ZERO_WIDTH = /[​-‍⁠﻿­]/g;

export function foldHandle(raw: unknown): string {
    const s = typeof raw === 'string' ? raw : '';
    return normHandle(s.replace(/^@/, '')).normalize('NFKC').replace(ZERO_WIDTH, '');
}

export function hasDot(raw: unknown): boolean {
    return DOTS.test(foldHandle(raw));
}

export const DOT_REFUSAL = "Handles can't contain a dot. Names after a dot are kept for agents and system accounts.";

export function humanClaimRefusal(raw: unknown): string | null {
    return hasDot(raw) ? DOT_REFUSAL : null;
}

export function agentBase(raw: unknown): string {
    return foldHandle(raw).replace(/^\$/, '').replace(new RegExp(`\\.${AGENT_TLD}$`), '');
}

export const agentHandle = (base: string) => `${base}.${AGENT_TLD}`;
export const isAgentHandle = (raw: unknown) => new RegExp(`^[a-z0-9][a-z0-9_-]{2,29}\\.${AGENT_TLD}$`).test(foldHandle(raw));
