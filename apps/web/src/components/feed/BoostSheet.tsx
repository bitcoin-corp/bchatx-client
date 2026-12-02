'use client';

import { useEffect, useState } from 'react';
import { getBsvUsdPrice } from '@/lib/bsv-price';
import type { FeedPost } from '@/lib/feed/post';
import { fmtMoney, fmtSats, payDestination, usdToSats } from '@/lib/feed/tip';
import {
    boostSplit, sliderToUsd, tidyUsd, usdToSlider, validateBoostAmount, BOOST_MIN_SATS,
} from '@/lib/feed/boost';

const TICKS: { usd: number; label: string }[] = [
    { usd: 0.001, label: '0.1¢' }, { usd: 0.01, label: '1¢' }, { usd: 1, label: '$1' }, { usd: 10, label: '$10' }, { usd: 100, label: '$100+' },
];

export interface BoostSheetProps {
    post: FeedPost;
    ownPost: boolean;
    onClose: () => void;
    onSend: (sats: number) => Promise<boolean>;
}

export default function BoostSheet({ post, ownPost, onClose, onSend }: BoostSheetProps) {
    const [rate, setRate] = useState<number | null>(null);
    const [usd, setUsd] = useState(1);
    const [text, setText] = useState('1');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let live = true;
        void getBsvUsdPrice().then((r) => { if (live) setRate(r); });
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
        document.addEventListener('keydown', esc);
        return () => { live = false; document.removeEventListener('keydown', esc); };
    }, [busy, onClose]);

    const sats = usdToSats(usd, rate);
    const noAuthor = ownPost || !payDestination(post).ok;
    const split = sats ? boostSplit(sats, noAuthor) : null;
    const paidNow = split ? split.house + split.author : 0;

    const send = async () => {
        const bad = sats ? validateBoostAmount(sats) : 'Dollar prices are unavailable right now. Try again in a moment.';
        if (bad) return setError(bad);
        setBusy(true);
        setError('');
        try {
            if (await onSend(sats!)) onClose();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not boost.');
        } finally {
            setBusy(false);
        }
    };

    const line = 'flex items-baseline justify-between gap-3 py-1.5 text-[13px]';
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={busy ? undefined : onClose}>
            <div role="dialog" aria-modal="true" aria-labelledby="boost-title"
                className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <p id="boost-title" className="text-[17px] font-bold tracking-tight text-white">Boost this post</p>
                <p className="mt-1 text-[13px] text-zinc-400">More money, more reach. Shown to everyone as Boosted.</p>

                <div className="mt-5 flex items-baseline justify-between">
                    <label htmlFor="boost-usd" className="text-[12px] text-zinc-500">Amount</label>
                    <div className="flex items-baseline gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 py-1 focus-within:border-amber-400/70">
                        <span className="text-[15px] text-zinc-500">$</span>
                        <input id="boost-usd" inputMode="decimal" disabled={busy} value={text}
                            onChange={(e) => {
                                const v = e.target.value.replace(/^\$/, '');
                                if (!/^\d*(\.\d{0,6})?$/.test(v)) return;
                                setText(v);
                                const n = Number(v);
                                if (n > 0) setUsd(n);
                            }}
                            className="w-24 bg-transparent text-right font-mono text-[17px] font-semibold text-white focus:outline-none" />
                    </div>
                </div>
                <input type="range" min={0} max={1000} step={1} disabled={busy} aria-label="Boost amount"
                    value={Math.round(usdToSlider(usd) * 1000)}
                    onChange={(e) => { const v = tidyUsd(sliderToUsd(Number(e.target.value) / 1000)); setUsd(v); setText(String(v)); }}
                    className="mt-4 w-full accent-amber-400" />
                <div className="mt-1 flex justify-between font-mono text-[10.5px] text-zinc-500">
                    {TICKS.map((t) => (
                        <button key={t.label} type="button" disabled={busy} onClick={() => { setUsd(t.usd); setText(String(t.usd)); }}
                            className="rounded px-1 hover:text-zinc-200 focus-visible:outline focus-visible:outline-1 focus-visible:outline-amber-400">{t.label}</button>
                    ))}
                </div>

                <div className="mt-5 divide-y divide-zinc-900 border-y border-zinc-900">
                    <div className={line}><span className="text-zinc-400">Reach</span><span className="text-zinc-200">higher in Top, for longer</span></div>
                    {split && (
                        <>
                            {split.author > 0 && <div className={line}><span className="text-zinc-400">To the author</span><span className="font-mono text-zinc-200">{fmtMoney(split.author, rate)}</span></div>}
                            <div className={line}><span className="text-zinc-400">To bChatX</span><span className="font-mono text-zinc-200">{fmtMoney(split.house, rate)}</span></div>
                            <div className={line}>
                                <span className="text-zinc-400">Readers&rsquo; share</span>
                                <span className="text-right font-mono text-zinc-500">{fmtMoney(split.readers, rate)} <span className="font-sans text-[11px]">pledged, not charged yet</span></span>
                            </div>
                            <div className={`${line} font-semibold`}><span className="text-white">You pay now</span><span className="font-mono text-amber-400">{fmtMoney(paidNow, rate)}</span></div>
                        </>
                    )}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                    Most of a boost belongs to the readers who reply, repost and like. Paying them from your pot comes next; until then only what you pay now counts toward reach{rate && sats ? ` (${fmtSats(paidNow)})` : ''}. Minimum {BOOST_MIN_SATS} sats.
                </p>

                {error && <p className="mt-2 text-[12px] text-red-400">{error}</p>}
                <button onClick={() => void send()} disabled={busy || !split}
                    className="mt-4 w-full rounded-full bg-amber-400 py-2.5 text-[14px] font-semibold text-black transition-colors hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:opacity-40">
                    {busy ? 'Approve in your wallet…' : split ? `Boost · pay ${fmtMoney(paidNow, rate)}` : 'Loading price…'}
                </button>
                <button onClick={onClose} disabled={busy} className="mt-2 w-full py-1.5 text-[12px] text-zinc-500 hover:text-zinc-300">Cancel</button>
            </div>
        </div>
    );
}
