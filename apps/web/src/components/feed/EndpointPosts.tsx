'use client';

import ErrorNotice from '@/components/ErrorNotice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import PostCard from '@/components/feed/PostCard';
import PostActions from '@/components/feed/PostActions';
import PostMenu from '@/components/feed/PostMenu';
import { useFeedViewer } from '@/components/feed/useFeedViewer';
import { isSensitivePost } from '@/lib/feed/nsfw';
import { mergePosts, postHref, type FeedPost } from '@/lib/feed/post';
import { withoutAuthors } from '@/lib/feed/timeline';

export default function EndpointPosts({ url, empty, onBody }: {
    url: string;
    empty: React.ReactNode;
    onBody?: (body: Record<string, unknown>) => void;
}) {
    const [posts, setPosts] = useState<FeedPost[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');
    const viewer = useFeedViewer();
    const router = useRouter();
    const gen = useRef(0);
    const busy = useRef(false);
    const sentinel = useRef<HTMLDivElement | null>(null);
    const onBodyRef = useRef(onBody);
    useEffect(() => { onBodyRef.current = onBody; }, [onBody]);

    const load = useCallback(async (from: string | null) => {
        if (busy.current && from) return;
        const my = from ? gen.current : ++gen.current;
        busy.current = true;
        setLoading(true);
        setError('');
        try {
            const r = await fetch(from ? `${url}${url.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(from)}` : url);
            if (my !== gen.current) return;
            const d = (await r.json().catch(() => ({}))) as { posts?: FeedPost[]; next?: string | null; error?: string };
            if (r.status === 429) throw new Error('The feed is busy. Try again in a moment.');
            if (!r.ok) throw new Error(d.error || 'Could not load these posts.');
            if (!from) onBodyRef.current?.(d as Record<string, unknown>);
            const got = Array.isArray(d.posts) ? d.posts : [];
            setPosts((prev) => (from ? mergePosts(prev, got) : got));
            setCursor(d.next ?? null);
            setDone(!d.next);
        } catch (e) {
            if (my === gen.current) setError(e instanceof Error ? e.message : 'Could not load these posts.');
        } finally {
            if (my === gen.current) { busy.current = false; setLoading(false); }
        }
    }, [url]);

    useEffect(() => {
        let live = true;
        queueMicrotask(() => {
            if (!live) return;
            busy.current = false;
            setPosts([]);
            setCursor(null);
            setDone(false);
            void load(null);
        });
        return () => { live = false; };
    }, [load]);

    useEffect(() => {
        const el = sentinel.current;
        if (!el || loading || done || error || !cursor) return;
        const io = new IntersectionObserver(
            (entries) => { if (entries.some((e) => e.isIntersecting) && !busy.current) void load(cursor); },
            { root: document.querySelector('main'), rootMargin: '800px 0px' },
        );
        io.observe(el);
        return () => io.disconnect();
    }, [cursor, done, error, loading, load]);

    const shown = withoutAuthors(posts, viewer.muted).filter((p) => !viewer.hiddenLocal.has(p.txid));
    const openPost = (p: FeedPost) => router.push(postHref(p));
    const reply = (p: FeedPost) => router.push(`${postHref(p)}${p.twetchId ? '&' : '?'}reply=1`);

    return (
        <div>
            {toast && (
                <button onClick={() => setToast('')} className="sticky top-16 z-20 mx-auto my-2 block rounded-full bg-zinc-800 px-4 py-1.5 text-[12px] text-white shadow-lg">{toast}</button>
            )}
            {viewer.termsModal}
            {shown.map((p) => (
                <PostCard key={p.txid} post={p} onOpen={openPost} sensitive={isSensitivePost(p)}
                    menu={<PostMenu post={p} viewer={viewer} onDone={setToast} />}
                    actions={<PostActions post={p} me={viewer.me} onReply={reply} beforeAct={viewer.ensureTerms} />} />
            ))}
            {error && (
                <div className="px-4 py-6 text-center text-sm">
                    <ErrorNotice message={error} className="text-red-400" />
                    <button onClick={() => void load(posts.length ? cursor : null)} className="mt-2 text-zinc-400 underline">Try again</button>
                </div>
            )}
            {!error && !loading && shown.length === 0 && empty}
            <div ref={sentinel} className="flex justify-center py-6">
                {loading ? <span className="text-xs text-zinc-600">Loading…</span>
                    : done && posts.length > 0 ? <span className="text-xs text-zinc-700">You&apos;re all caught up.</span> : null}
            </div>
        </div>
    );
}
