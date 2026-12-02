'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { clock, filterLive, LIVE_FILTERS, LIVE_POLL_MS, mergeLive, perMinute, type LiveFilter, type LiveLine } from '@/lib/feed/live';

type Line = LiveLine & { arrived: number };

const LABEL: Record<LiveFilter, string> = { all: 'all', bchat: 'bchat', twetch: 'twetch', treechat: 'treechat', peck: 'peck' };

export default function LiveTerminal({ muted, hiddenLocal, filterStrong, offscreen = false }: {
    offscreen?: boolean;
    muted: ReadonlySet<string>;
    hiddenLocal: ReadonlySet<string>;
    filterStrong: boolean;
}) {
    const [stream, setStream] = useState<Line[]>([]);
    const [paused, setPaused] = useState(false);
    const [filter, setFilter] = useState<LiveFilter>('all');
    const [status, setStatus] = useState<'connecting' | 'live' | 'retrying'>('connecting');
    const [now, setNow] = useState(() => Date.now());
    const pausedRef = useRef(paused);
    useEffect(() => { pausedRef.current = paused || offscreen; }, [paused, offscreen]);

    useEffect(() => {
        let stop = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let wait = LIVE_POLL_MS;
        const tick = async () => {
            if (stop) return;
            if (!pausedRef.current && document.visibilityState === 'visible') {
                try {
                    const res = await fetch('/api/feed/live');
                    if (res.status === 429) { setStatus('retrying'); wait = 30_000; }
                    else {
                        const body = (await res.json()) as { lines?: LiveLine[] };
                        const lines = Array.isArray(body.lines) ? body.lines : [];
                        const t = Date.now();
                        setStream((prev) => mergeLive(prev, lines, t).stream);
                        setStatus(res.ok ? 'live' : 'retrying');
                        wait = res.ok ? LIVE_POLL_MS : 10_000;
                    }
                } catch { setStatus('retrying'); wait = 10_000; }
            }
            setNow(Date.now());
            if (!stop) timer = setTimeout(tick, wait);
        };
        void tick();
        return () => { stop = true; if (timer) clearTimeout(timer); };
    }, []);

    const shown = useMemo(() => filterLive(stream, filter, muted, hiddenLocal), [stream, filter, muted, hiddenLocal]);
    const rate = perMinute(shown, now, 3_600_000);

    return (
        <section aria-label="Live on-chain feed" className="min-w-0 bg-black font-mono text-[12px] leading-relaxed text-[var(--bx-gold,#EBB828)]">
            <div className="sticky top-[var(--feed-head-h,0px)] z-[9] flex flex-wrap items-center gap-2 border-b border-zinc-900 bg-black/95 px-3 py-2">
                <span className="text-[#5be37d]">{status === 'live' ? '● live' : status === 'connecting' ? '○ connecting' : '○ retrying'}</span>
                <span className="text-zinc-500" aria-live="polite">{rate} {rate === 1 ? 'post' : 'posts'} in the last hour</span>
                <button onClick={() => setPaused((p) => !p)} aria-pressed={paused}
                    className="ml-auto rounded border border-zinc-700 px-2 py-0.5 text-zinc-300 hover:border-zinc-500">
                    {paused ? 'resume' : 'pause'}
                </button>
                <div role="radiogroup" aria-label="App" className="flex w-full gap-1 overflow-x-auto [scrollbar-width:none]">
                    {LIVE_FILTERS.map((f) => (
                        <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}
                            className={`shrink-0 rounded px-2 py-0.5 ${filter === f ? 'bg-[var(--bx-gold,#EBB828)] text-black' : 'text-zinc-400 hover:text-zinc-200'}`}>
                            {LABEL[f]}
                        </button>
                    ))}
                </div>
            </div>
            <ol className="px-3 py-2">
                <li className="text-zinc-500">
                    $ tail -f bsv://social{filter === 'all' ? '' : `?app=${filter}`}
                    <span className="ml-1 inline-block w-[0.6em] animate-pulse bg-[var(--bx-gold,#EBB828)] motion-reduce:animate-none" aria-hidden>&nbsp;</span>
                </li>
                {shown.length === 0 && <li className="text-zinc-600">waiting for posts…</li>}
                {shown.map((l) => (
                    <li key={l.txid} className="break-words border-b border-zinc-950 py-0.5 [overflow-wrap:anywhere]">
                        <span className="text-zinc-600">{clock(l.at)}</span>{' '}
                        <span className="text-[#5be37d]">[{l.app}]</span>{' '}
                        <span className="text-zinc-300">{l.who}</span>{' '}
                        <span>{l.strong && filterStrong ? '•••' : l.text}</span>{' '}
                        <a href={l.href} className="text-zinc-600 underline decoration-zinc-800 hover:text-zinc-300" title={l.txid}>{l.txid.slice(0, 8)}</a>
                    </li>
                ))}
            </ol>
        </section>
    );
}
