'use client';

import ErrorNotice from '@/components/ErrorNotice';
import { safeName } from '@/lib/feed/language';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFeedPublisher } from '@/components/feed/useFeedPublisher';
import { postHref, type FeedPost } from '@/lib/feed/post';
import { buildLikeScript } from '@/lib/feed/script';
import { walletRefusalMessage } from '@/lib/feed/publish-client';
import { fmtMoney, fmtSats, payDestination, planPayment } from '@/lib/feed/tip';
import TipSheet from '@/components/feed/TipSheet';
import BoostSheet from '@/components/feed/BoostSheet';
import { boostAvailable, boostHouseAddress, planBoost, type BoostTotal } from '@/lib/feed/boost';
import { getBsvUsdPrice } from '@/lib/bsv-price';
import { postCounts } from '@/lib/feed/post-counts';
import { Check, Share2 } from 'lucide-react';
import { absoluteUrl, shareOrCopy } from '@/lib/share-link';
import { RACK } from '@/lib/message-rack-ui';

const LIKED = 'bchat.feed.liked.v1';

function readLiked(): Set<string> {
    try { return new Set(JSON.parse(localStorage.getItem(LIKED) || '[]') as string[]); } catch { return new Set(); }
}
function writeLiked(s: Set<string>) {
    try { localStorage.setItem(LIKED, JSON.stringify([...s].slice(-2000))); } catch {  }
}

export interface PostActionsProps {
    post: FeedPost;
    me: string | null;
    onReply?: (p: FeedPost) => void;
    beforeAct?: () => Promise<boolean>;
    boost?: BoostTotal;
    share?: { href: string; title: string };
}

export default function PostActions({ post, me, onReply, beforeAct, boost, share: shareAs }: PostActionsProps) {
    const [boosting, setBoosting] = useState<null | { own: boolean; me: string | null }>(null);
    const [boostedDelta, setBoostedDelta] = useState(0);
    const [canBoost, setCanBoost] = useState(false);
    const [rate, setRate] = useState<number | null>(null);
    const [liked, setLiked] = useState(false);
    const [delta, setDelta] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [tipping, setTipping] = useState(false);
    const [tippedDelta, setTippedDelta] = useState(0);
    const { publish, walletModal } = useFeedPublisher(me);
    const payable = payDestination(post);
    const router = useRouter();

    useEffect(() => {
        let live = true;
        queueMicrotask(() => { if (live) setLiked(readLiked().has(post.txid)); });
        queueMicrotask(() => { if (live) setCanBoost(boostAvailable()); });
        return () => { live = false; };
    }, [post.txid]);

    const toLogin = () => router.push(`/signin?next=${encodeURIComponent(postHref(post))}`);

    const like = async () => {
        if (!me) return toLogin();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            if (beforeAct && !(await beforeAct())) return;
            const unlike = liked;
            const done = await publish(() => buildLikeScript(post.txid, undefined, unlike), unlike ? 'bChat unlike' : 'bChat like');
            if (!done) return;
            const s = readLiked();
            if (unlike) s.delete(post.txid); else s.add(post.txid);
            writeLiked(s);
            setLiked(!unlike);
            setDelta((d) => d + (unlike ? -1 : 1));
        } catch (e) {
            setError(walletRefusalMessage(e) ?? (e instanceof Error ? e.message : 'Could not like.'));
        } finally {
            setBusy(false);
        }
    };

    const pay = async (kind: 'tip' | 'like', sats: number): Promise<boolean> => {
        if (beforeAct && !(await beforeAct())) return false;
        const plan = planPayment(kind, post, sats);
        const done = await publish(() => plan.script, kind === 'tip' ? 'bChat tip' : 'bChat paid like', plan.payment);
        if (!done) return false;
        setTippedDelta((t) => t + sats);
        if (kind === 'like' && !liked) {
            const s = readLiked();
            s.add(post.txid);
            writeLiked(s);
            setLiked(true);
            setDelta((d) => d + 1);
        }
        return true;
    };
    const [shareNote, setShareNote] = useState<'' | 'Link copied' | 'Could not copy'>('');
    useEffect(() => {
        if (!shareNote) return;
        const t = setTimeout(() => setShareNote(''), 1600);
        return () => clearTimeout(t);
    }, [shareNote]);
    const share = async () => {
        const url = absoluteUrl(shareAs?.href ?? postHref(post), window.location.origin);
        const out = await shareOrCopy({ url, title: shareAs?.title ?? `${safeName(post.author.name)} on bChatX` });
        if (out === 'copied') setShareNote('Link copied');
        else if (out === 'failed') setShareNote('Could not copy');
    };
    const counts = postCounts(post, { likes: delta, tipped: tippedDelta });
    const tipped = counts.tipped;

    const boostedSats = (boost?.sats ?? 0) + boostedDelta;
    useEffect(() => {
        if (!boostedSats) return;
        let live = true;
        void getBsvUsdPrice().then((r) => { if (live) setRate(r); });
        return () => { live = false; };
    }, [boostedSats]);

    const openBoost = async () => {
        if (!me) return toLogin();
        const mine = await fetch('/api/feed/boosts?mine=1', { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null)).catch(() => null) as { addresses?: string[] } | null;
        const own = !!mine?.addresses?.includes(post.author.address);
        setBoosting({ own, me: own ? post.author.address : null });
    };
    const sendBoost = async (sats: number): Promise<boolean> => {
        if (beforeAct && !(await beforeAct())) return false;
        const plan = planBoost(post, sats, boostHouseAddress(), boosting?.me ?? null);
        const done = await publish(() => plan.script, 'bChatX boost', plan.payment);
        if (!done) return false;
        setBoostedDelta((b) => b + plan.split.house + plan.split.author);
        return true;
    };

    return (
        <>
            <button onClick={() => (me ? onReply?.(post) : toLogin())} title="Reply" aria-label={counts.aria.replies}
                className="flex items-center gap-1 rounded-full px-1 py-0.5 hover:text-sky-400">
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5z" />
                </svg>
                <span aria-hidden>{counts.show.replies}</span>
            </button>
            <button onClick={() => void like()} disabled={busy} aria-pressed={liked}
                title={post.source === 'bchat' ? (liked ? 'Unlike' : 'Like') : `Like on bChat (references the ${post.source === 'twetch' ? 'Twetch' : 'Treechat'} original)`}
                className={`flex items-center gap-1 rounded-full px-1 py-0.5 ${liked ? 'text-rose-500' : 'hover:text-rose-400'} disabled:opacity-50`}>
                <svg width={16} height={16} viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />
                </svg>
                <span aria-hidden>{counts.show.likes}</span>
                <span className="sr-only">{counts.aria.likes}</span>
            </button>
            <button onClick={() => (me ? setTipping(true) : toLogin())} aria-label={`Tip. ${counts.aria.tips}`}
                title={payable.ok ? `Tip ${safeName(post.author.name)}${tipped ? ` (${fmtSats(tipped)} from ${counts.tips} ${counts.tips === 1 ? 'tip' : 'tips'} so far)` : ''}` : `Tips unavailable: ${payable.reason}`}
                className={`flex items-center gap-1 rounded-full px-1 py-0.5 ${payable.ok ? 'hover:text-amber-400' : 'opacity-40'} ${tipped ? 'text-amber-400' : ''}`}>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" /><path d="M14.5 9.5c-.4-.9-1.4-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.1 0-2.1-.6-2.5-1.5M12 6.5V8m0 8v1.5" />
                </svg>
                <span>{tipped ? fmtSats(tipped) : ''}</span>
            </button>
            {canBoost && (
                <button onClick={() => void openBoost()} aria-label="Boost" title="Boost: pay for more reach"
                    className="flex items-center gap-1 rounded-full px-1 py-0.5 hover:text-amber-400">
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                </button>
            )}
            <button type="button" onClick={() => void share()} aria-label="Share this post" title="Share a link to this post"
                className={RACK.feedShare(shareNote === 'Link copied')}>
                {shareNote === 'Link copied' ? <Check className="h-[15px] w-[15px]" strokeWidth={2.4} aria-hidden /> : <Share2 className="h-[15px] w-[15px]" strokeWidth={1.8} aria-hidden />}
                <span aria-hidden>{shareNote || 'Share'}</span>
            </button>
            <span className="sr-only" role="status">{shareNote}</span>
            {boostedSats > 0 && (
                <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold text-amber-400" title="Someone paid to boost this post's reach">
                    Boosted · {fmtMoney(boostedSats, rate)}
                </span>
            )}
            {error && <ErrorNotice message={error} as="span" className="text-[11px] text-red-400" />}
            {boosting && <BoostSheet post={post} ownPost={boosting.own} onClose={() => setBoosting(null)} onSend={sendBoost} />}
            {tipping && <TipSheet post={post} onClose={() => setTipping(false)} onSend={pay} />}
            {walletModal}
        </>
    );
}
