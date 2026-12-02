'use client';

import ErrorNotice from '@/components/ErrorNotice';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import FeedComposer from '@/components/feed/FeedComposer';
import PostActions from '@/components/feed/PostActions';
import PostCard from '@/components/feed/PostCard';
import { FocusContext, useFocusModal } from '@/components/feed/FocusModal';
import { mergePosts, postHref, type FeedPost } from '@/lib/feed/post';
import PostMenu from '@/components/feed/PostMenu';
import { useFeedViewer } from '@/components/feed/useFeedViewer';
import { authorKeys } from '@/lib/feed/timeline';
import { isSensitivePost } from '@/lib/feed/nsfw';
import { sortRepliesByPriority } from '@/lib/bchatx-plus-perks';

export interface ThreadData { post: FeedPost; parent: FeedPost | null; replies: FeedPost[] }

export default function PostThread({ id, tw, initial, focusReply = false }: {
    id: string; tw: number | null; initial: ThreadData | null; focusReply?: boolean;
}) {
    const router = useRouter();
    const [data, setData] = useState<ThreadData | null>(initial);
    const [error, setError] = useState(initial ? '' : '');
    const viewer = useFeedViewer();
    const me = viewer.me;
    const [toast, setToast] = useState('');
    const [replying, setReplying] = useState(focusReply);

    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let live = true;
        if (!initial) {
            const twUsed = tw ?? rememberedTw(id);
            fetch(`/api/feed/post/${id}${twUsed ? `?tw=${twUsed}` : ''}`)
                .then(async (r) => {
                    const b = await r.json().catch(() => ({}));
                    if (!live) return;
                    if (r.ok) { setData(b as ThreadData); setError(''); }
                    else setError((b as { error?: string }).error || 'Could not load this post.');
                })
                .catch(() => live && setError('Could not load this post.'));
        }
        return () => { live = false; };
    }, [id, tw, initial, attempt]);
    useEffect(() => { if (data?.post.twetchId) rememberTw(data.post.txid, data.post.twetchId); }, [data]);

    const open = (p: FeedPost) => router.push(postHref(p));
    const actions = (p: FeedPost) => (
        <PostActions post={p} me={me} beforeAct={viewer.ensureTerms}
            onReply={(x) => (x.txid === data?.post.txid ? setReplying(true) : router.push(`${postHref(x)}${x.twetchId ? '&' : '?'}reply=1`))} />
    );
    const menu = (p: FeedPost) => <PostMenu post={p} viewer={viewer} onDone={setToast} />;
    const hidden = (p: FeedPost) => viewer.hiddenLocal.has(p.txid) || authorKeys(p).some((k) => viewer.muted.has(k));
    const threadList = data ? [...(data.parent ? [data.parent] : []), data.post, ...data.replies].filter((p) => !hidden(p)) : [];
    const focus = useFocusModal(threadList, (p) => (
        <PostCard post={p} focused sensitive={isSensitivePost(p)} menu={menu(p)} actions={actions(p)} />
    ));

    return (
        <FocusContext.Provider value={focus.open}>
        <div className="mx-auto w-full max-w-2xl">
            {focus.modal}
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-zinc-900 bg-black/95 px-4 py-2.5 backdrop-blur">
                <button onClick={() => (window.history.length > 1 ? router.back() : router.push('/feed'))} className="text-sm text-zinc-400 hover:text-white" aria-label="Back">←</button>
                <span className="text-[15px] font-semibold">Post</span>
            </div>
            {!data && !error && <p className="px-4 py-10 text-center text-xs text-zinc-600">Loading…</p>}
            {error && (
                <div className="px-4 py-10 text-center">
                    <ErrorNotice message={error} className="text-sm text-zinc-500" />
                    <div className="mt-4 flex justify-center gap-2">
                        <button onClick={() => { setError(''); setAttempt((n) => n + 1); }} className="rounded-full border border-white/15 px-4 py-2 text-[13px] font-semibold text-zinc-200 hover:bg-white/[0.06]">Try again</button>
                        <button onClick={() => router.push('/feed')} className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-zinc-200">Back to feed</button>
                    </div>
                </div>
            )}
            {viewer.termsModal}
            {data && (
                <>
                    {data.parent && !hidden(data.parent) && (
                        <PostCard post={data.parent} compact onOpen={open} sensitive={isSensitivePost(data.parent)} menu={menu(data.parent)} actions={actions(data.parent)} />
                    )}
                    {hidden(data.post) ? (
                        <p className="border-b border-zinc-900 px-4 py-6 text-center text-[13px] text-zinc-500">You muted this author or reported this post.</p>
                    ) : (
                        <PostCard post={data.post} focused sensitive={isSensitivePost(data.post)} menu={menu(data.post)} actions={actions(data.post)} />
                    )}
                    {toast && <p className="px-4 py-2 text-center text-[12px] text-zinc-400">{toast}</p>}
                    {me && replying && (
                        <FeedComposer handle={me} replyTo={data.post} autoFocus beforePost={viewer.ensureTerms}
                            onPosted={(p) => setData((d) => (d ? { ...d, replies: sortRepliesByPriority(mergePosts([p], d.replies)) } : d))} />
                    )}
                    {data.replies.filter((r) => !hidden(r)).map((r) => (
                        data.post.source === 'twetch' && r.source !== 'twetch' ? (
                            <div key={r.txid} className="relative">
                                <span title="This reply is on bChatX only, not visible on Twetch"
                                    className="pointer-events-none absolute right-12 top-2 z-[1] rounded-full border border-zinc-700 px-1.5 py-px text-[10px] text-zinc-400">bChatX</span>
                                <PostCard post={r} compact onOpen={open} sensitive={isSensitivePost(r)} menu={menu(r)} actions={actions(r)} />
                            </div>
                        ) : <PostCard key={r.txid} post={r} compact onOpen={open} sensitive={isSensitivePost(r)} menu={menu(r)} actions={actions(r)} />
                    ))}
                    {data.replies.length === 0 && <p className="px-4 py-8 text-center text-xs text-zinc-600">No replies yet.</p>}
                </>
            )}
        </div>
        </FocusContext.Provider>
    );
}

const TW_KEY = (txid: string) => `bchatx.tw.${txid.toLowerCase()}`;
function rememberedTw(txid: string): number | null {
    try { const n = Number(localStorage.getItem(TW_KEY(txid))); return Number.isSafeInteger(n) && n > 0 ? n : null; } catch { return null; }
}
function rememberTw(txid: string, tw: number) {
    try { localStorage.setItem(TW_KEY(txid), String(tw)); } catch {  }
}
