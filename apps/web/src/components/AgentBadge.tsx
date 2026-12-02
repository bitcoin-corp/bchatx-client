'use client';

import { profileHref } from '@/lib/profile-href';
import { agentBadgeText } from '@/lib/agent-accounts-rules';

export default function AgentBadge({ owner, bot = false, showOwner = false, className = '' }: { owner?: string | null; bot?: boolean | null; showOwner?: boolean; className?: string }) {
    const { label, title } = agentBadgeText({ owner, bot });
    const text = showOwner && owner ? `${label} · run by @${owner}` : label;
    const look = `shrink-0 whitespace-nowrap rounded-full border border-sky-400/50 bg-sky-400/10 px-1.5 py-px text-[10px] font-semibold leading-4 text-sky-300 ${className}`;
    if (!owner) return <span title={title} aria-label={title} className={look}>{text}</span>;
    return (
        <a href={profileHref(owner)} onClick={(e) => e.stopPropagation()} title={title} aria-label={title}
            className={`${look} hover:bg-sky-400/20`}>
            {text}
        </a>
    );
}
