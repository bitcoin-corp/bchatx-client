'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { SOURCE_REGISTRY, type Source } from '@/lib/feed/sources';
import { APP_TILE_ART, loadRecent, markUsed, orderApps, type AppTileId, type RecentApps } from '@/lib/feed/app-carousel';

type App = { id: AppTileId; label: string };

export default function AppCarousel({ apps, active, onPick }: { apps: readonly App[]; active: string; onPick: (id: AppTileId) => void }) {
    const track = useRef<HTMLDivElement>(null);
    const [recent, setRecent] = useState<RecentApps>({});
    const [edge, setEdge] = useState({ start: true, end: false });

    useEffect(() => {
        let r: RecentApps = {};
        try { r = loadRecent(localStorage); } catch {  }
        queueMicrotask(() => setRecent(r));
    }, []);

    const ordered = useMemo(() => orderApps(apps, recent), [apps, recent]);

    const syncEdges = useCallback(() => {
        const el = track.current;
        if (!el) return;
        setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    }, []);

    useEffect(() => {
        syncEdges();
        const el = track.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(syncEdges);
        ro.observe(el);
        return () => ro.disconnect();
    }, [syncEdges, ordered.length]);

    const page = (dir: 1 | -1) => {
        const el = track.current;
        if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
    };

    const pick = (id: AppTileId) => {
        try { markUsed(localStorage, id); } catch {  }
        onPick(id);
    };

    const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const next = track.current?.querySelectorAll<HTMLButtonElement>('[data-app-tile]')[i + (e.key === 'ArrowRight' ? 1 : -1)];
        next?.focus();
        next?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    };

    const arrow = 'absolute top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950/90 text-zinc-200 shadow-lg backdrop-blur transition hover:border-zinc-500 hover:text-white disabled:pointer-events-none disabled:opacity-30';

    return (
        <div className="hidden px-4 pb-2 pt-3 md:block" data-app-carousel>
            <div className="relative">
                <button type="button" aria-label="Scroll apps left" onClick={() => page(-1)} disabled={edge.start} className={`${arrow} -left-1`}>
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
                </button>
                <div ref={track} onScroll={syncEdges} role="toolbar" aria-label="Apps"
                    className="flex snap-x snap-mandatory scroll-px-10 gap-3 overflow-x-auto scroll-smooth px-10 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {ordered.map((a, i) => {
                        const on = active === a.id;
                        const art = a.id === 'all' ? null : (APP_TILE_ART[a.id as Source] ?? SOURCE_REGISTRY[a.id as Source].icon);
                        return (
                            <button key={a.id} type="button" data-app-tile aria-pressed={on} title={a.label}
                                onClick={() => pick(a.id)} onKeyDown={(e) => onKey(e, i)}
                                className={`group flex w-[84px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-2xl p-2 outline-none transition focus-visible:ring-2 focus-visible:ring-white/70 ${on ? 'bg-zinc-900' : 'hover:bg-zinc-900/60'}`}>
                                <span className={`flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl ring-1 transition group-hover:scale-[1.04] ${on ? 'ring-2 ring-white' : 'ring-zinc-800'} ${art ? 'bg-zinc-900' : 'bg-gradient-to-br from-zinc-700 to-zinc-900'}`}>
                                    {art
                                        // eslint-disable-next-line @next/next/no-img-element
                                        ? <img src={art} alt="" width={56} height={56} loading="lazy" className="h-full w-full object-cover" />
                                        : <span className="text-[13px] font-semibold text-white">All</span>}
                                </span>
                                <span className={`max-w-full truncate text-[12px] ${on ? 'font-semibold text-white' : 'text-zinc-400 group-hover:text-zinc-200'}`}>{a.label}</span>
                            </button>
                        );
                    })}
                </div>
                <button type="button" aria-label="Scroll apps right" onClick={() => page(1)} disabled={edge.end} className={`${arrow} -right-1`}>
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7.5 4.5 13 10l-5.5 5.5" /></svg>
                </button>
            </div>
            <p className="mt-1 text-right text-[10px] text-zinc-600">Logos belong to their owners</p>
        </div>
    );
}
