'use client';

import { useEffect, useRef, useState } from 'react';
import LiveTerminal from './LiveTerminal';
import { RailSpace } from '@/components/bchatx/RailSpace';
import { railRows, type RailRow, type RailSpaceInput } from '@/lib/bchatx-shell';
import type { ChainSnapshot } from '@/lib/feed/live-chain';

function useOnScreen<T extends Element>() {
    const ref = useRef<T | null>(null);
    const [on, setOn] = useState(true);
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === 'undefined') return;
        const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: '100px 0px' });
        io.observe(el);
        return () => io.disconnect();
    }, []);
    return [ref, on] as const;
}

function usePoll<T>(url: string, ms: number, on: boolean): T | null {
    const [data, setData] = useState<T | null>(null);
    useEffect(() => {
        if (!on) return;
        let stop = false;
        const tick = () => {
            if (document.visibilityState !== 'visible') return;
            fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!stop && d) setData(d as T); }).catch(() => {  });
        };
        tick();
        const t = window.setInterval(tick, ms);
        return () => { stop = true; window.clearInterval(t); };
    }, [url, ms, on]);
    return data;
}

function LiveDot({ on }: { on: boolean }) {
    return on
        ? <span className="flex items-center gap-1 font-mono text-[11px] text-[var(--bx-gold,#EBB828)]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--bx-gold,#EBB828)]" />Live</span>
        : <span className="font-mono text-[11px] text-zinc-600">paused</span>;
}

function Card({ title, on, children, cardRef, ...rest }: { title: string; on: boolean; children: React.ReactNode; cardRef: React.Ref<HTMLElement> } & Record<`data-${string}`, string>) {
    return (
        <section ref={cardRef} {...rest} className="border-b border-zinc-900 px-4 py-4">
            <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-bold">{title}</h2>
                <LiveDot on={on} />
            </div>
            {children}
        </section>
    );
}

const ago = (ms: number, now: number) => {
    const s = Math.max(0, Math.round((now - ms) / 1000));
    return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s ago` : `${Math.floor(s / 3600)}h ago`;
};

function ChainCard() {
    const [ref, on] = useOnScreen<HTMLElement>();
    const c = usePoll<ChainSnapshot>('/api/feed/live/chain', 15_000, on);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!on) return;
        const t = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(t);
    }, [on]);
    const stat = (label: string, value: string) => (
        <div className="rounded-xl border border-zinc-800 px-3 py-2">
            <div className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</div>
            <div className="font-mono text-[18px] font-bold">{value}</div>
        </div>
    );
    return (
        <Card title="BSV chain" on={on && !!c} cardRef={ref} data-live-card="chain">
            {!c ? <p className="text-[13px] text-zinc-500">Reading the chain…</p> : (
                <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {stat('Block', c.height.toLocaleString('en-US'))}
                        {stat('Found', ago(c.lastBlockAt, now))}
                        {stat('Tx/s', c.txPerSec == null ? '–' : c.txPerSec.toFixed(c.txPerSec < 10 ? 1 : 0))}
                        {stat('Fee', c.feeSatPerKb == null ? '–' : `${c.feeSatPerKb} sat/kB`)}
                    </div>
                    <ul className="mt-3 space-y-1 font-mono text-[12px] text-zinc-400">
                        {c.blocks.map((b) => (
                            <li key={b.height} className="flex justify-between">
                                <a href={`https://whatsonchain.com/block-height/${b.height}`} target="_blank" rel="noopener noreferrer" className="hover:text-white">#{b.height.toLocaleString('en-US')}</a>
                                <span>{b.tx.toLocaleString('en-US')} tx · {ago(b.at, now)}</span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </Card>
    );
}

function SpacesCard() {
    const [ref, on] = useOnScreen<HTMLElement>();
    const d = usePoll<{ live?: RailSpaceInput[] }>('/api/bitsign/spaces', 15_000, on);
    const rows: RailRow[] = railRows(Array.isArray(d?.live) ? d!.live! : [], 6);
    return (
        <section ref={ref} data-live-card="spaces" className={rows.length ? 'border-b border-zinc-900 px-4 py-4' : 'hidden'}>
            <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-bold">Spaces live now</h2>
                <LiveDot on={on} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">{rows.map((r) => <RailSpace key={r.key} r={r} />)}</div>
        </section>
    );
}

type TbShot = { txid: string; game: string | null; ammo: string; n: number | null; seenAt: string; blockHeight: number | null };
type TbSnap = { total: number; games: { game: string; blasts: number }[]; ammo: { ticker: string; blasts: number }[]; at: number };

function TokenBlasterCard() {
    const [ref, on] = useOnScreen<HTMLElement>();
    const t = usePoll<TbSnap>('/api/feed/live/tokenblaster', 30_000, on);
    const recent = usePoll<{ items?: TbShot[] }>('https://www.tokenblaster.lol/api/blasts/recent?limit=8', 10_000, on);
    const shots = Array.isArray(recent?.items) ? recent!.items!.filter((x) => /^[0-9a-f]{64}$/.test(x.txid)).slice(0, 8) : [];
    const [first, setFirst] = useState<number | null>(null);
    if (t && first == null) setFirst(t.total);
    const since = t && first != null ? t.total - first : 0;
    return (
        <Card title="TokenBlaster · blasts on chain, 24h" on={on && !!t} cardRef={ref} data-live-card="tokenblaster">
            {!t ? <p className="text-[13px] text-zinc-500">Reading tokenblaster.lol…</p> : (
                <>
                    <div className="flex items-baseline gap-3">
                        <span className="font-mono text-[28px] font-bold">{t.total.toLocaleString('en-US')}</span>
                        {since > 0 && <span className="font-mono text-[13px] text-[var(--bx-gold,#EBB828)]">+{since.toLocaleString('en-US')} while you watched</span>}
                    </div>
                    <ul className="mt-2 space-y-1 text-[13px]">
                        {t.games.map((g) => (
                            <li key={g.game} className="flex justify-between">
                                <a href={`https://www.tokenblaster.lol/arcade/${g.game}`} target="_blank" rel="noopener noreferrer" className="font-bold uppercase hover:underline">{g.game}</a>
                                <span className="font-mono text-zinc-400">{g.blasts.toLocaleString('en-US')}</span>
                            </li>
                        ))}
                    </ul>
                    {shots.length > 0 && (
                        <ul className="mt-3 space-y-1 font-mono text-[12px] text-zinc-400" data-live-shots="">
                            {shots.map((x) => (
                                <li key={x.txid} className="flex justify-between gap-2">
                                    <a href={`https://whatsonchain.com/tx/${x.txid}`} target="_blank" rel="noopener noreferrer" className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap hover:text-white">
                                        {x.game ? `${x.game.toUpperCase()} · ${x.n != null ? `${x.n} ` : ''}${x.ammo}` : 'LOCK & LOAD · loaded'} · {x.txid.slice(0, 8)}
                                    </a>
                                    <span className="shrink-0">{x.blockHeight == null ? 'mempool' : `#${x.blockHeight}`} · {ago(Date.parse(x.seenAt), t.at)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {t.ammo.length > 0 && (
                        <div className="mt-3">
                            <div className="text-[11px] uppercase tracking-wide text-zinc-500">By ammo</div>
                            <ul className="mt-1 space-y-1 text-[13px]">
                                {t.ammo.map((a) => (
                                    <li key={a.ticker} className="flex justify-between">
                                        <span>{a.ticker === 'sats' ? 'Sats' : a.ticker.includes('@') ? `$${a.ticker.split('@')[0]}` : `$${a.ticker.toUpperCase()}`}</span>
                                        <span className="font-mono text-zinc-400">{a.blasts.toLocaleString('en-US')}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </>
            )}
        </Card>
    );
}

function PostsCard(props: { muted: ReadonlySet<string>; hiddenLocal: ReadonlySet<string>; filterStrong: boolean }) {
    const [ref, on] = useOnScreen<HTMLElement>();
    return (
        <Card title="Posts landing on chain" on={on} cardRef={ref} data-live-card="posts">
            <LiveTerminal {...props} offscreen={!on} />
        </Card>
    );
}

export default function LiveCards(props: { muted: ReadonlySet<string>; hiddenLocal: ReadonlySet<string>; filterStrong: boolean }) {
    return (
        <div data-live-cards="">
            <SpacesCard />
            <ChainCard />
            <TokenBlasterCard />
            <PostsCard {...props} />
        </div>
    );
}
