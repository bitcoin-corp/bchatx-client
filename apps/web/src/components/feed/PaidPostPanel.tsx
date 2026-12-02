'use client';

import { useEffect, useState } from 'react';
import ErrorNotice from '@/components/ErrorNotice';
import { useFeedPublisher } from '@/components/feed/useFeedPublisher';
import { kindOf } from '@/lib/feed/media';
import { getBsvUsdPrice } from '@/lib/bsv-price';
import { escrowPostKey, pendingPostKey } from '@/lib/feed/paid-post-client';
import { fmtUsdCents, fromB64, openLocked, paidPostsEnabled, type LockedBody } from '@/lib/feed/paid-post';
import { BCHAT_CLIENT_FEE, fmtMoney, fmtSats, planPayment } from '@/lib/feed/tip';
import type { FeedPost } from '@/lib/feed/post';

type Offer = { priceCents: number; sats: number | null; rate: number | null; payTo: string; quote: string | null; house: { pct: number; address: string } | null; signIn: boolean };
type Opened = { access: 'author' | 'buyer' | 'subscriber'; body: LockedBody; urls: string[]; unlocks?: number; earnedSats?: number };
type State =
    | { k: 'loading' }
    | { k: 'offer'; offer: Offer; confirm: boolean; busy: string; error: string }
    | { k: 'open'; opened: Opened }
    | { k: 'off'; note: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function openFrom(res: { key: string; envelope: string; access: 'author' | 'buyer' | 'subscriber'; unlocks?: number; earnedSats?: number }): Promise<Opened> {
    const body = await openLocked(fromB64(res.envelope), res.key);
    const urls = body.media.map((m) => URL.createObjectURL(new Blob([fromB64(m.b64) as BlobPart], { type: m.mime })));
    return { access: res.access, body, urls, unlocks: res.unlocks, earnedSats: res.earnedSats };
}

async function fetchState(txid: string, retried = false): Promise<State> {
    const r = await fetch(`/api/feed/paid/${txid}`, { credentials: 'same-origin', cache: 'no-store' }).catch(() => null);
    if (!r) return { k: 'off', note: 'Could not reach bChatX.' };
    const b = await r.json().catch(() => ({}));
    if (r.ok) {
        try { return { k: 'open', opened: await openFrom(b) }; } catch { return { k: 'off', note: 'This post could not be opened.' }; }
    }
    if (r.status === 402) return { k: 'offer', offer: b as Offer, confirm: false, busy: '', error: '' };
    const pending = r.status === 404 && !retried ? pendingPostKey(txid) : null;
    if (pending) {
        const esc = await escrowPostKey(txid, pending, 2);
        return esc.ok ? fetchState(txid, true) : { k: 'off', note: `Key not with bChatX yet: ${esc.error}` };
    }
    return { k: 'off', note: r.status === 404 ? 'Not on sale yet.' : (b.error ?? 'Not available.') };
}

export function PaidBadge({ cents }: { cents: number }) {
    return (
        <span title={`Paid post · ${fmtUsdCents(cents)} to unlock`}
            className="shrink-0 rounded-full border border-[#F5C542]/40 bg-[#F5C542]/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-[#F5C542]">
            Paid
        </span>
    );
}

export default function PaidPostPanel({ post }: { post: FeedPost }) {
    const [state, setState] = useState<State>({ k: 'loading' });
    const [handle, setHandle] = useState<string | null>(null);
    const [rate, setRate] = useState<number | null>(null);
    const { publish, walletModal } = useFeedPublisher(handle);
    const cents = post.locked?.priceCents ?? 0;

    useEffect(() => {
        if (!paidPostsEnabled() || !post.locked) return;
        let live = true;
        void fetch('/api/feed/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))
            .then((b: { handle?: string } | null) => { if (live) setHandle(b?.handle ?? null); }).catch(() => {});
        void fetchState(post.txid).then((st) => { if (live) setState(st); });
        void getBsvUsdPrice().then((r) => { if (live) setRate(r); });
        return () => { live = false; };
    }, [post.locked, post.txid]);

    useEffect(() => () => { if (state.k === 'open') state.opened.urls.forEach((u) => URL.revokeObjectURL(u)); }, [state]);

    if (!paidPostsEnabled() || !post.locked) return null;

    const pay = async () => {
        if (state.k !== 'offer' || state.busy) return;
        const set = (patch: Partial<Extract<State, { k: 'offer' }>>) => setState((s) => (s.k === 'offer' ? { ...s, ...patch } : s));
        set({ busy: 'Checking…', error: '' });
        try {
            const r = await fetch(`/api/feed/paid/${post.txid}`, { credentials: 'same-origin', cache: 'no-store' });
            const b = await r.json().catch(() => ({}));
            if (r.ok) return setState({ k: 'open', opened: await openFrom(b) });
            if (r.status !== 402) throw new Error(b.error ?? 'Not available.');
            const offer = b as Offer;
            if (!offer.quote || !offer.sats) throw new Error(offer.signIn ? 'Sign in to unlock.' : 'The price is not available right now.');
            const plan = planPayment('tip', { txid: post.txid, source: 'bchat', author: { address: offer.payTo } }, offer.sats, offer.house ?? BCHAT_CLIENT_FEE);
            set({ busy: 'Approve in your wallet…' });
            const done = await publish(() => plan.script, 'bChatX unlock', { ...plan.payment, label: `Unlock post ${fmtUsdCents(offer.priceCents)}` });
            if (!done) return set({ busy: '' });
            set({ busy: 'Confirming payment…' });
            for (let i = 0; ; i++) {
                const u = await fetch(`/api/feed/paid/${post.txid}`, {
                    method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ paymentTxid: done.txid, quote: offer.quote }),
                });
                const ub = await u.json().catch(() => ({}));
                if (u.ok) return setState({ k: 'open', opened: await openFrom(ub) });
                if (!(u.status === 503 && ub.retry) || i >= 5) throw new Error(`${ub.error ?? 'Could not unlock.'} Your payment (${done.txid.slice(0, 8)}…) is on chain; reopen this post to try again, you will not be charged twice.`);
                await wait(3000);
            }
        } catch (e) {
            set({ busy: '', error: e instanceof Error ? e.message : 'Could not unlock.' });
        }
    };

    const box = 'mt-2 rounded-2xl border border-[#F5C542]/25 bg-[#F5C542]/[0.04] p-3';
    return (
        <div onClick={(e) => e.stopPropagation()}>
            {state.k === 'loading' && <div className={`${box} text-[13px] text-zinc-500`}>Locked post · {fmtUsdCents(cents)}</div>}
            {state.k === 'off' && <div className={`${box} text-[13px] text-zinc-500`}>Locked post · {fmtUsdCents(cents)} · {state.note}</div>}
            {state.k === 'offer' && (
                <div className={box}>
                    {!state.confirm ? (
                        <button onClick={() => setState({ ...state, confirm: true, error: '' })}
                            className="w-full rounded-full bg-[#F5C542] py-2 text-[14px] font-bold text-black hover:bg-[#FFD24D]">
                            Unlock for {fmtUsdCents(state.offer.priceCents)}
                        </button>
                    ) : (
                        <>
                            <p className="text-[14px] font-semibold text-white">Pay {fmtUsdCents(state.offer.priceCents)} to unlock?</p>
                            <p className="mt-1 text-[12px] leading-snug text-zinc-400">
                                {state.offer.sats ? `≈ ${fmtSats(state.offer.sats)} in BSV, ` : ''}straight to the author&apos;s wallet
                                {state.offer.house ? ` (plus a ${state.offer.house.pct}% bChatX fee, shown in your wallet)` : ''}.
                                On-chain payments are final and cannot be refunded. You pay once; it stays unlocked for you.
                            </p>
                            <div className="mt-2 flex gap-2">
                                <button onClick={() => setState({ ...state, confirm: false })} disabled={!!state.busy}
                                    className="flex-1 rounded-full border border-white/10 py-2 text-[13px] font-semibold text-zinc-300 hover:bg-white/5">Cancel</button>
                                <button onClick={() => void pay()} disabled={!!state.busy}
                                    className="flex-1 rounded-full bg-[#F5C542] py-2 text-[13px] font-bold text-black hover:bg-[#FFD24D] disabled:opacity-50">
                                    {state.busy || `Pay ${fmtUsdCents(state.offer.priceCents)}`}
                                </button>
                            </div>
                        </>
                    )}
                    {state.error && <ErrorNotice message={state.error} className="mt-2 text-[12px] text-red-400" />}
                </div>
            )}
            {state.k === 'open' && (
                <div className={box}>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#F5C542]">
                        {state.opened.access === 'author'
                            ? `Your paid post · ${fmtUsdCents(cents)} · ${state.opened.unlocks ?? 0} unlock${state.opened.unlocks === 1 ? '' : 's'} · earned ${fmtMoney(state.opened.earnedSats ?? 0, rate)}`
                            : state.opened.access === 'subscriber' ? 'Unlocked · subscriber' : 'Unlocked'}
                    </p>
                    {state.opened.body.text && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-zinc-100">{state.opened.body.text}</p>}
                    {state.opened.body.media.map((m, i) => {
                        const kind = kindOf(m.mime);
                        const src = state.opened.urls[i];
                        return kind === 'video'
                            ? <video key={i} src={src} controls playsInline className="mt-2 max-h-96 w-full rounded-xl bg-black" />
                            : kind === 'audio'
                                ? <audio key={i} src={src} controls className="mt-2 w-full" />
                                // eslint-disable-next-line @next/next/no-img-element
                                : <img key={i} src={src} alt="" className="mt-2 max-h-96 w-full rounded-xl object-contain" />;
                    })}
                </div>
            )}
            {walletModal}
        </div>
    );
}
