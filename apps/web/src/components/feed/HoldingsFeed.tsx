'use client';

import { useState } from 'react';
import EmptyScene from '@/components/EmptyScene';
import EndpointPosts from '@/components/feed/EndpointPosts';
import { Avatar } from '@/components/bchatx/Avatar';

interface Followed { ticker: string; name: string; avatar: string | null; href: string; posting: boolean }

export default function HoldingsFeed() {
    const [accounts, setAccounts] = useState<Followed[] | null>(null);
    return (
        <div>
            {accounts && accounts.length > 0 && (
                <div className="flex gap-2 overflow-x-auto border-b border-zinc-900 px-4 py-2 [scrollbar-width:none]">
                    {accounts.map((a) => (
                        <a key={a.ticker} href={a.href} className="flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-800 py-1 pl-1 pr-2.5 text-[12px] text-zinc-300 hover:border-zinc-600">
                            <Avatar src={a.avatar} name={a.ticker} size={20} />
                            {a.name}
                        </a>
                    ))}
                </div>
            )}
            <EndpointPosts url="/api/feed/holdings"
                onBody={(b) => setAccounts(Array.isArray(b.accounts) ? (b.accounts as Followed[]) : [])}
                empty={
                    <EmptyScene seed="holdings-feed"
                        title={accounts && accounts.length === 0 ? 'Hold a token. Follow it.' : 'Quiet here. For now.'} />
                } />
        </div>
    );
}
