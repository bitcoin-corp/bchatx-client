'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Avatar } from '@/components/bchatx/Avatar';
import { alwaysOpenLine } from '@/lib/space-always-open-rules';
import { RecBadge } from '@/components/spaces/RecBadge';
import { FaceStack, LiveBadge, listeningLabel, SpaceCover, SpeakingBars } from '@/components/spaces/LiveSpaceVisuals';
import { plusLabel, type RailRow } from '@/lib/bchatx-shell';

export function RailSpace({ r }: { r: RailRow }) {
    const faces = [{ src: r.hostAvatar, name: r.hostName }, ...r.stagePics.map((src) => ({ src, name: '' }))].slice(0, r.discs);
    return (
        <Link href={r.href} data-bchatx-live-space="" className="group block overflow-hidden rounded-xl border transition-colors duration-150 hover:border-[var(--brand-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
            style={{ borderColor: 'var(--brand-edge)' }}>
            <SpaceCover src={r.cover} seed={r.key} className="h-[132px]">
                <div className="flex h-full flex-col justify-between p-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">{r.alwaysOpen ? <OpenBadge /> : <LiveBadge small />}{r.rec && <RecBadge small startedAt={r.rec.started_at} />}</span>
                        {r.gated && <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white"><Lock size={11} aria-hidden /> Holders</span>}
                    </div>
                    <div className="min-w-0">
                        <div className="line-clamp-2 text-[16px] font-extrabold leading-tight text-white">{r.title}</div>
                        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-white/80">
                            <Avatar src={r.hostAvatar} name={r.hostName} size={18} />
                            <span className="truncate"><span className="font-semibold text-white">{r.hostName}</span>{r.hostTag && <span className="ml-1 text-white/60">{r.hostTag}</span>}</span>
                        </div>
                    </div>
                </div>
            </SpaceCover>
            <div className="flex items-center gap-2 px-3 py-2.5" style={{ background: 'var(--brand-card)' }}>
                <FaceStack faces={faces} size={22} ring="var(--brand-card)" />
                {r.more > 0 && <span className="text-[12px] font-bold" style={{ color: 'var(--brand-accent)' }}>{plusLabel(r.more)}</span>}
                <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-[12px]" style={{ color: 'var(--brand-muted)' }}>
                    {r.alwaysOpen ? alwaysOpenLine(r.present) : <><SpeakingBars size={11} /> {listeningLabel(r.present)}</>}
                </span>
                <span className="inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px] font-bold transition-transform duration-150 group-active:scale-95"
                    style={{ background: 'var(--brand-accent)', color: 'var(--brand-accent-ink)' }}>
                    {r.alwaysOpen ? 'Join' : 'Listen'}
                </span>
            </div>
        </Link>
    );
}

function OpenBadge() {
    return <span className="inline-flex items-center rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-[#F5B800]">Open 24/7</span>;
}
