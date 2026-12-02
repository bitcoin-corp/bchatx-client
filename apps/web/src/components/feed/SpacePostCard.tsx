'use client';

import { Mic, Radio, CalendarClock, Play } from 'lucide-react';
import InSpaceRing from '@/components/spaces/InSpaceRing';
import { profileHref } from '@/lib/profile-href';
import type { FeedPost, SpacePostInfo } from '@/lib/feed/post';
import { durationText, listeningText } from '@/lib/feed/space-posts-rules';

export default function SpacePostCard({ post, space }: { post: FeedPost; space: SpacePostInfo }) {
    const live = space.kind === 'live';
    const host = space.host;
    return (
        <article data-space-card={space.kind} data-space-ticker={space.ticker} className="border-b border-zinc-900 px-4 py-3">
            <a href={space.url} className="block rounded-2xl border p-4 transition-colors hover:bg-zinc-950/70"
                style={{
                    borderColor: live ? 'var(--brand-accent, #FFD24D)' : '#27272a',
                    background: live ? 'linear-gradient(135deg, color-mix(in srgb, var(--brand-accent, #FFD24D) 16%, #0a0a0a), #0a0a0a)' : '#0a0a0a',
                }}>
                <div className="flex items-center gap-2 text-[12px] font-extrabold tracking-wide">
                    <Badge kind={space.kind} />
                    <span className="truncate text-zinc-400">Space · {space.roomName}</span>
                </div>
                <div className="mt-2 text-[17px] font-extrabold leading-snug text-zinc-100">{space.title}</div>
                {space.blurb && <p className="mt-1 text-[14px] text-zinc-400">{space.blurb}</p>}

                {live && space.stage.length > 0 && (
                    <div className="mt-3 flex items-center gap-2">
                        {space.stage.map((s) => (
                            <InSpaceRing key={s.handle} handle={s.handle} size={32}>
                                <Face handle={s.handle} avatar={s.avatar} />
                            </InSpaceRing>
                        ))}
                    </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 truncate text-[14px] text-zinc-400">
                        <Line space={space} />
                    </div>
                    <span className="shrink-0 rounded-full px-4 py-1.5 text-[14px] font-bold"
                        style={{ background: live ? 'var(--brand-ink, #fff)' : '#27272a', color: live ? 'var(--brand-bg, #000)' : '#f4f4f5' }}>
                        {live ? 'Listen' : space.kind === 'upcoming' ? 'Details' : space.owned ? 'Own it' : 'Play'}
                    </span>
                </div>
            </a>
            {host && (
                <div className="mt-1.5 pl-1 text-[12px] text-zinc-500">
                    Host <a href={profileHref(host)} className="hover:text-zinc-300">@{host}</a>
                    {space.entryLine ? ` · ${space.entryLine}` : ''}
                    {post.external === 'bradio' && space.kind === 'recording' && space.owned ? ' · podcast NFT in bWalletX' : ''}
                </div>
            )}
        </article>
    );
}

function Badge({ kind }: { kind: SpacePostInfo['kind'] }) {
    if (kind === 'live') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-white" style={{ background: '#e0245e' }}>
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
            </span>
        );
    }
    if (kind === 'upcoming') {
        return <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-zinc-200"><CalendarClock size={12} /> COMING UP</span>;
    }
    return <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-zinc-200"><Play size={12} /> RECORDING</span>;
}

function Line({ space }: { space: SpacePostInfo }) {
    if (space.kind === 'live') {
        return <><Radio size={14} className="mr-1 inline" />{space.speakers > 0 ? `${space.speakers} on stage · ` : ''}{listeningText(space.listeners)}</>;
    }
    if (space.kind === 'upcoming') {
        const len = durationText(space.duration);
        return <><CalendarClock size={14} className="mr-1 inline" />{whenText(space.startsAt)}{len ? ` · ${len}` : ''}</>;
    }
    const len = durationText(space.duration);
    return <><Mic size={14} className="mr-1 inline" />{len ?? 'Recording'}{space.previewUrl && !space.owned ? ' · preview' : ''}</>;
}

function whenText(iso: string): string {
    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) return '';
    const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((day(at) - day(new Date())) / 86_400_000);
    return `${diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : at.toLocaleDateString('en-GB', { weekday: 'short' })} ${time}`;
}

function Face({ handle, avatar }: { handle: string; avatar: string | null }) {
    return avatar
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={avatar} alt={`@${handle}`} title={`@${handle}`} width={32} height={32} className="h-8 w-8 rounded-full object-cover" loading="lazy" />
        : <span title={`@${handle}`} className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-[12px] font-bold uppercase text-zinc-300">{handle.slice(0, 1)}</span>;
}
