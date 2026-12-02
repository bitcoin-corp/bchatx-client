'use client';

import ErrorNotice from '@/components/ErrorNotice';
import { nameView } from '@/lib/feed/language';
import { BlurredName } from '@/components/feed/PostCard';
import { useEffect, useState } from 'react';
import { getBsvUsdPrice } from '@/lib/bsv-price';
import { shortAddress, type FeedPost } from '@/lib/feed/post';
import {
    clientFeeFor, fmtMoney, homeShareFor, fmtSats, PAID_LIKE_DEFAULT_SATS, payDestination, tipPresetSats, TIP_MIN_SATS, usdToSats, validateAmount,
    type PayTo,
} from '@/lib/feed/tip';

const PAID_LIKE_PREF = 'bchat.feed.paidLike.v1';

export function paidLikeSats(): number {
    try {
        const n = Number(localStorage.getItem(PAID_LIKE_PREF));
        return Number.isSafeInteger(n) && !validateAmount(n) ? n : PAID_LIKE_DEFAULT_SATS;
    } catch { return PAID_LIKE_DEFAULT_SATS; }
}
function savePaidLikeSats(n: number) {
    try { localStorage.setItem(PAID_LIKE_PREF, String(n)); } catch {  }
}

export interface TipSheetProps {
    post?: FeedPost;
    paymail?: { address: string; name: string };
    onClose: () => void;
    onSend: (kind: 'tip' | 'like', sats: number) => Promise<boolean>;
}

export default function TipSheet({ post, paymail, onClose, onSend }: TipSheetProps) {
    const [rate, setRate] = useState<number | null>(null);
    const [sats, setSats] = useState<number | null>(null);
    const [usdText, setUsdText] = useState('');
    const [likeSats, setLikeSats] = useState(PAID_LIKE_DEFAULT_SATS);
    const [editLike, setEditLike] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const dest: PayTo = post ? payDestination(post)
        : paymail ? { ok: true, address: paymail.address } : { ok: false, reason: 'There is nowhere to send it.' };
    const name = post?.author.name ?? paymail?.name ?? '';
    const presets = tipPresetSats(rate);

    useEffect(() => {
        let live = true;
        queueMicrotask(() => { if (live) setLikeSats(paidLikeSats()); });
        void getBsvUsdPrice().then((r) => { if (live) setRate(r); });
        return () => { live = false; };
    }, []);

    const amount = sats ?? presets[1];
    const send = async (kind: 'tip' | 'like', n: number) => {
        const bad = validateAmount(n);
        if (bad) return setError(bad);
        setBusy(true);
        setError('');
        try {
            if (await onSend(kind, n)) onClose();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not send.');
        } finally {
            setBusy(false);
        }
    };

    const btn = 'flex-1 rounded-xl py-2 text-[13px] font-semibold';
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={busy ? undefined : onClose}>
            <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-4" onClick={(e) => e.stopPropagation()}>
                <p className="text-sm font-semibold text-white">Tip {nameView(name) === 'blur' ? <BlurredName className="font-semibold">{name}</BlurredName> : name}</p>
                {!dest.ok ? (
                    <>
                        <p className="mt-2 text-[13px] text-zinc-400">Tips are not available on this post. {dest.reason}</p>
                        <button onClick={onClose} className="mt-4 w-full rounded-full border border-zinc-700 py-2 text-[13px] text-zinc-300">Close</button>
                    </>
                ) : (
                    <>
                        <p className="mt-1 text-[12px] text-zinc-500">
                            {post
                                ? <>Paid in BSV to {post.source === 'twetch' ? "the author's Twetch signing key" : 'the address that signed this post'} ({shortAddress(dest.address)}), in the same transaction as the tip. No bChat fee.</>
                                : <>Paid in BSV straight to their bWalletX paymail, <span className="break-all text-zinc-300">{dest.address}</span>. No bChat fee.</>}
                        </p>
                        <div className="mt-3 flex gap-2">
                            {presets.map((v) => (
                                <button key={v} onClick={() => { setSats(v); setUsdText(''); }} disabled={busy}
                                    className={`${btn} ${v === amount ? 'bg-amber-400 text-black' : 'border border-zinc-800 text-zinc-200 hover:border-zinc-500'}`}>
                                    {fmtMoney(v, rate)}
                                </button>
                            ))}
                        </div>
                        <input
                            inputMode="decimal" disabled={busy}
                            placeholder={rate ? 'Other amount in $, e.g. 0.10' : `Other amount in sats (min ${TIP_MIN_SATS})`}
                            value={usdText}
                            onChange={(e) => {
                                const v = e.target.value.replace(/^\$/, '');
                                if (rate ? !/^\d*(\.\d{0,2})?$/.test(v) : !/^\d*$/.test(v)) return;
                                setUsdText(v);
                                const n = rate ? usdToSats(Number(v), rate) : Number(v);
                                if (n) setSats(n);
                            }}
                            aria-label={rate ? 'Amount in US dollars' : 'Amount in sats'}
                            className="mt-2 w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-[14px] text-white focus:border-zinc-500 focus:outline-none" />
                        <p className="mt-1 text-[11px] text-zinc-500">{rate ? `≈ ${fmtSats(amount)}` : 'Dollar prices unavailable right now; amounts in sats.'}</p>
                        {post && (() => {
                            const fee = clientFeeFor(amount);
                            return fee ? <p className="mt-2 text-[11px] text-zinc-500">Plus a {fmtSats(fee.satoshis)} bChat fee, paid separately. The author still gets the full amount.</p> : null;
                        })()}
                        {post && (() => {
                            const home = homeShareFor(post.source, amount);
                            return home ? <p className="mt-1 text-[11px] text-zinc-500">{home.app} gets {fmtMoney(home.satoshis, rate)}{rate ? ` (${fmtSats(home.satoshis)})` : ''} on top, for hosting this post. The author still gets the full amount.</p> : null;
                        })()}
                        {error && <ErrorNotice message={error} className="mt-2 text-[12px] text-red-400" />}
                        <button onClick={() => void send('tip', amount)} disabled={busy}
                            className="mt-3 w-full rounded-full bg-amber-400 py-2.5 text-[14px] font-semibold text-black disabled:opacity-40">
                            {busy ? 'Approve in your wallet…' : `Tip ${fmtMoney(amount, rate)}`}
                        </button>
                        {post && <div className="mt-3 border-t border-zinc-900 pt-3">
                            <button onClick={() => void send('like', likeSats)} disabled={busy}
                                className="w-full rounded-full border border-rose-500/60 py-2 text-[13px] font-semibold text-rose-300 hover:bg-rose-500/10 disabled:opacity-40">
                                ♥ Paid like · {fmtMoney(likeSats, rate)}{rate ? ` (${fmtSats(likeSats)})` : ''}
                            </button>
                            {editLike ? (
                                <label className="mt-2 flex items-center gap-2 text-[12px] text-zinc-500">
                                    Paid like amount (sats)
                                    <input type="number" min={TIP_MIN_SATS} step={1} value={likeSats}
                                        onChange={(e) => setLikeSats(Math.floor(Number(e.target.value) || 0))}
                                        onBlur={() => { if (!validateAmount(likeSats)) savePaidLikeSats(likeSats); else setLikeSats(paidLikeSats()); }}
                                        className="w-28 rounded-lg border border-zinc-800 bg-black px-2 py-1 text-white" />
                                </label>
                            ) : (
                                <button onClick={() => setEditLike(true)} className="mt-1 w-full text-center text-[11px] text-zinc-500 underline hover:text-zinc-300">
                                    Change paid like amount
                                </button>
                            )}
                        </div>}
                    </>
                )}
            </div>
        </div>
    );
}
