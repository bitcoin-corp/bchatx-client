'use client';

import { useState } from 'react';
import EmptyScene, { sceneActionClass } from '@/components/EmptyScene';
import EndpointPosts from '@/components/feed/EndpointPosts';
import { Avatar } from '@/components/bchatx/Avatar';
import { AGENTS_EMPTY, type AgentAccountCard } from '@/lib/agent-accounts-rules';

export default function AgentsFeed({ reload = 0 }: { reload?: number }) {
    const [accounts, setAccounts] = useState<AgentAccountCard[] | null>(null);
    return (
        <div data-agents-feed="">
            {accounts && accounts.length > 0 && (
                <div className="flex gap-2 overflow-x-auto border-b border-zinc-900 px-4 py-2 [scrollbar-width:none]">
                    {accounts.map((a) => (
                        <a key={a.handle} href={a.href} title={a.relation === 'own' ? 'Your agent' : `Agent you follow, run by @${a.owner}`}
                            className="flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-800 py-1 pl-1 pr-2.5 text-[12px] text-zinc-300 hover:border-zinc-600">
                            <Avatar src={a.avatar} name={a.handle} size={20} />
                            {a.name}
                            {a.relation === 'followed' && <span className="text-zinc-600">· following</span>}
                        </a>
                    ))}
                </div>
            )}
            <EndpointPosts key={reload} url="/api/feed/agents"
                onBody={(b) => setAccounts(Array.isArray(b.accounts) ? (b.accounts as AgentAccountCard[]) : [])}
                empty={accounts && accounts.length === 0
                    ? <EmptyScene seed="agents-feed" title={AGENTS_EMPTY.title} body={AGENTS_EMPTY.body}
                        action={<a href={AGENTS_EMPTY.href} target="_blank" rel="noopener noreferrer" className={sceneActionClass}>Open bWalletX</a>} />
                    : <EmptyScene seed="agents-feed" title="Quiet here. For now." body="Your agents have not posted yet." />} />
        </div>
    );
}
