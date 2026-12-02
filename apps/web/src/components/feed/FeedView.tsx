'use client';

import EmptyScene from '@/components/EmptyScene';
import ErrorNotice from '@/components/ErrorNotice';
import LiveCards from './LiveCards';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchHeight, fetchPostLocks } from '@/lib/feed/api';
import { rankByLocked, summarizeLocks, type LockSummary } from '@/lib/feed/locks';
import { boostTotals, rankWithBoosts, withoutBoosted, type BoostTotal } from '@/lib/feed/boost';
import { filterFeed, mergePosts, postHref, SOURCES, type FeedPost, type Source } from '@/lib/feed/post';
import { SOURCE_REGISTRY } from '@/lib/feed/sources';
import HoldingsFeed from '@/components/feed/HoldingsFeed';
import AgentsFeed from '@/components/feed/AgentsFeed';
import { FEED_MODES, feedModeKey, parseFeedMode, type FeedMode } from '@/lib/agent-accounts-rules';
import PostCard from '@/components/feed/PostCard';
import { FocusContext, useFocusModal } from '@/components/feed/FocusModal';
import FeedSettingsButton from '@/components/feed/FeedSettings';
import MoveFromXCard from './MoveFromXCard';
import FeedComposer from '@/components/feed/FeedComposer';
import { sharedTextFrom } from '@/lib/feed/share-from-room';
import PostActions from '@/components/feed/PostActions';
import PostMenu from '@/components/feed/PostMenu';
import { useFeedViewer } from '@/components/feed/useFeedViewer';
import { withoutAuthors } from '@/lib/feed/timeline';
import { isSensitivePost } from '@/lib/feed/nsfw';
import AppCarousel from './AppCarousel';
import { applyTwetchSwitch } from '@/lib/feed/feed-safety';
import { useLanguagePrefs } from '@/components/feed/useLanguagePrefs';
import { useRouter, useSearchParams } from 'next/navigation';
import { afterPage, canAutoLoad, FRESH_PAGING, retryAfterSeconds, timelineUrl, type PagingState } from '@/lib/feed/paging';

type Sort = 'latest' | 'top' | 'locked';
const SORT_LABEL: Record<Sort, string> = { latest: 'Latest', top: 'Top', locked: 'Most locked' };
type Filter = Source | 'all' | 'holdings' | 'outside';

const OUTSIDE: readonly Source[] = ['twetch', 'treechat', 'peck', 'fwetch', 'hodlocker', 'relayx', 'coingeek', 'other'];
const keepFor = (f: Filter, p: FeedPost) => f === 'all' || (f === 'outside' ? OUTSIDE.includes(p.source) : p.source === f);
const SOON: { id: string; label: string }[] = [{ id: 'bmovies', label: 'bMovies' }, { id: 'bmusic', label: 'bMusic' }, { id: 'bvideo', label: 'bVideo' }];
const filterLabel = (f: Filter) => f === 'all' ? 'All sources' : f === 'outside' ? 'bChat feed' : f === 'holdings' ? 'Holdings' : SOURCE_REGISTRY[f].label;

export default function FeedView({ initial = null }: { initial?: { posts: FeedPost[]; next: string | null } | null } = {}) {
    const [posts, setPosts] = useState<FeedPost[]>(() => initial?.posts ?? []);
    const viewer = useFeedViewer();
    const langPrefs = useLanguagePrefs();
    const me = viewer.me;
    const [toast, setToast] = useState('');
    const [cursor, setCursor] = useState<string | null>(() => initial?.next ?? null);
    const [done, setDone] = useState(() => !!initial && !initial.next);
    const [loading, setLoading] = useState(!initial);
    const seeded = useRef(!!initial);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [mode, setMode] = useState<FeedMode>('all');
    const [agentsGen, setAgentsGen] = useState(0);
    const [sort, setSort] = useState<Sort>('latest');
    const [live, setLive] = useState(false);
    const [liveOff, setLiveOff] = useState(false);
    const [sortOpen, setSortOpen] = useState(false);
    const [srcOpen, setSrcOpen] = useState(false);
    const [locks, setLocks] = useState<Record<string, LockSummary>>({});
    const [locksLoading, setLocksLoading] = useState(false);
    const [boostRows, setBoostRows] = useState<Record<string, { target: string; paid: number; at: number }[]>>({});
    const router = useRouter();
    const busy = useRef(false);
    const sentinel = useRef<HTMLDivElement | null>(null);

    const [paging, setPaging] = useState<PagingState>(FRESH_PAGING);
    const [retryAt, setRetryAt] = useState<number | null>(null);
    const [notice, setNotice] = useState('');
    const gen = useRef(0);
    const retried = useRef(false);
    const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const filterRef = useRef<Filter>('all');
    const postsRef = useRef<FeedPost[]>([]);
    useEffect(() => { postsRef.current = posts; }, [posts]);
    const [shareDraft, setShareDraft] = useState('');
    useEffect(() => {
        const t = sharedTextFrom(window.location.search);
        if (t) queueMicrotask(() => setShareDraft(t));
    }, []);
    const params = useSearchParams();
    const composeOpen = params?.get('compose') === '1';
    const closeCompose = useCallback(() => router.replace('/feed', { scroll: false }), [router]);
    useEffect(() => {
        if (!composeOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeCompose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [composeOpen, closeCompose]);
    useEffect(() => {
        if (!me) return;
        let saved: FeedMode = 'all';
        try { saved = parseFeedMode(localStorage.getItem(feedModeKey(me))); } catch {  }
        queueMicrotask(() => setMode(saved));
    }, [me]);
    const chooseMode = useCallback((m: FeedMode) => {
        setMode(m);
        if (me) { try { localStorage.setItem(feedModeKey(me), m); } catch {  } }
    }, [me]);
    const agents = mode === 'agents' && !!me;
    const mutedRef = useRef(viewer.muted);
    const hiddenRef = useRef(viewer.hiddenLocal);
    useEffect(() => { mutedRef.current = viewer.muted; hiddenRef.current = viewer.hiddenLocal; }, [viewer.muted, viewer.hiddenLocal]);

    const loadRef = useRef<((from: string | null) => Promise<void>) | null>(null);
    const load = useCallback(async (from: string | null, manual = false) => {
        if (busy.current && from) return;
        const my = from ? gen.current : ++gen.current;
        if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
        if (manual) retried.current = false;
        busy.current = true;
        setLoading(true);
        setError('');
        setNotice('');
        setRetryAt(null);
        if (!from) setPaging(FRESH_PAGING);
        try {
            const res = await fetch(timelineUrl(filterRef.current === 'holdings' || filterRef.current === 'outside' ? 'all' : filterRef.current, from));
            if (my !== gen.current) return;
            if (res.status === 429) {
                const secs = retryAfterSeconds(res.headers.get('retry-after'));
                if (!retried.current) {
                    retried.current = true;
                    setNotice(`Feed is busy — retrying in ${secs}s`);
                    setRetryAt(Date.now() + secs * 1000);
                    retryTimer.current = setTimeout(() => {
                        retryTimer.current = null;
                        if (my === gen.current) void loadRef.current?.(from);
                    }, secs * 1000);
                    return;
                }
                throw new Error(`The feed is busy. Try again in ${secs}s.`);
            }
            if (!res.ok) throw new Error(`Feed error (${res.status})`);
            retried.current = false;
            const body = (await res.json()) as { posts?: FeedPost[]; next?: string | null };
            const got = Array.isArray(body.posts) ? body.posts : [];
            const have = new Set(from ? postsRef.current.map((p) => p.txid.toLowerCase()) : []);
            const fresh = withoutAuthors(got, mutedRef.current)
                .filter((p) => !have.has(p.txid.toLowerCase()) && !hiddenRef.current.has(p.txid))
                .filter((p) => keepFor(filterRef.current, p));
            setPaging((s) => afterPage(from ? s : FRESH_PAGING, fresh.length));
            setPosts((prev) => (from ? mergePosts(prev, got) : got));
            setCursor(body.next ?? null);
            setDone(!body.next);
        } catch (e) {
            if (my === gen.current) setError(e instanceof Error ? e.message : 'Could not load the feed.');
        } finally {
            if (my === gen.current) {
                busy.current = false;
                setLoading(false);
            }
        }
    }, []);
    useLayoutEffect(() => { loadRef.current = load; });

    useEffect(() => () => { if (retryTimer.current) clearTimeout(retryTimer.current); }, []);

    useEffect(() => {
        filterRef.current = filter;
        if (filter === 'holdings') return;
        if (seeded.current) { seeded.current = false; if (filter === 'all') return; }
        let cancelled = false;
        queueMicrotask(() => {
            if (cancelled) return;
            busy.current = false;
            retried.current = false;
            postsRef.current = [];
            setPosts([]);
            setCursor(null);
            setDone(false);
            void load(null);
        });
        return () => { cancelled = true; };
    }, [filter, load]);

    const autoOk = canAutoLoad({ inFlight: loading, done, error: !!error, cursor, paging, retryAt });

    useEffect(() => {
        const el = sentinel.current;
        if (!el || !autoOk) return;
        const io = new IntersectionObserver(
            (entries) => { if (entries.some((e) => e.isIntersecting) && cursor && !busy.current) void load(cursor); },
            { root: document.querySelector('main'), rootMargin: '800px 0px' },
        );
        io.observe(el);
        return () => io.disconnect();
    }, [autoOk, cursor, load]);

    useEffect(() => {
        if (sort !== 'locked') return;
        const missing = posts.filter((p) => !p.external && !(p.txid in locks)).slice(0, 60);
        if (!missing.length) return;
        let live = true;
        queueMicrotask(() => live && setLocksLoading(true));
        (async () => {
            const height = await fetchHeight().catch(() => 0);
            const got = await Promise.allSettled(missing.map((p) => fetchPostLocks(p.txid)));
            if (!live) return;
            const next: Record<string, LockSummary> = {};
            missing.forEach((p, i) => {
                const r = got[i];
                next[p.txid] = summarizeLocks(r.status === 'fulfilled' ? r.value : [], height);
            });
            setLocks((prev) => ({ ...prev, ...next }));
            setLocksLoading(false);
        })();
        return () => { live = false; };
    }, [sort, posts, locks]);

    useEffect(() => {
        const missing = posts.map((p) => p.txid.toLowerCase()).filter((t) => !(t in boostRows)).slice(0, 100);
        if (!missing.length) return;
        let live = true;
        fetch(`/api/feed/boosts?txids=${missing.join(',')}`)
            .then((r) => (r.ok ? r.json() : { rows: [] }))
            .catch(() => ({ rows: [] }))
            .then((b: { rows?: { target: string; paid: number; at: number }[] }) => {
                if (!live) return;
                const next: Record<string, { target: string; paid: number; at: number }[]> = {};
                for (const t of missing) next[t] = [];
                for (const r of b.rows ?? []) (next[r.target] ??= []).push(r);
                setBoostRows((prev) => ({ ...prev, ...next }));
            });
        return () => { live = false; };
    }, [posts, boostRows]);
    const boosts = useMemo<Map<string, BoostTotal>>(() => boostTotals(Object.values(boostRows).flat()), [boostRows]);

    const shown = useMemo(() => {
        const visible = withoutAuthors(posts, viewer.muted).filter((p) => !viewer.hiddenLocal.has(p.txid));
        const kept = filter === 'holdings' ? [] : filter === 'all' ? applyTwetchSwitch(filterFeed(visible, filter), !langPrefs.hideTwetch) : filter === 'outside' ? visible.filter((p) => keepFor('outside', p)) : filterFeed(visible, filter);
        const unboosted = withoutBoosted(kept, boosts, langPrefs.hideBoosted);
        // eslint-disable-next-line react-hooks/purity -- boost decay is ranked at the moment the inputs change, by design
        return sort === 'locked' ? rankByLocked(unboosted, locks) : sort === 'top' ? rankWithBoosts(unboosted, boosts, Date.now()) : unboosted;
    }, [posts, filter, sort, locks, boosts, viewer.muted, viewer.hiddenLocal, langPrefs.hideTwetch, langPrefs.hideBoosted]);

    const openPost = (p: FeedPost) => (p.external ? window.open(postHref(p), '_blank', 'noopener,noreferrer') : router.push(postHref(p)));
    const reply = (p: FeedPost) => router.push(`${postHref(p)}${p.twetchId ? '&' : '?'}reply=1`);
    const rootRef = useRef<HTMLDivElement>(null);
    const headRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const head = headRef.current, root = rootRef.current;
        if (!head || !root || typeof ResizeObserver === 'undefined') return;
        const set = () => root.style.setProperty('--feed-head-h', `${head.offsetHeight}px`);
        set();
        const ro = new ResizeObserver(set);
        ro.observe(head);
        return () => ro.disconnect();
    }, []);

    const focus = useFocusModal(shown, (p) => (
        <PostCard post={p} lock={locks[p.txid]} focused sensitive={isSensitivePost(p)}
            menu={p.external ? undefined : <PostMenu post={p} viewer={viewer} onDone={setToast} />}
            actions={p.external ? <></> : <PostActions post={p} me={me} onReply={reply} beforeAct={viewer.ensureTerms} boost={boosts.get(p.txid.toLowerCase())} />} />
    ));

    return (
        <FocusContext.Provider value={focus.open}>
        <div ref={rootRef} className="mx-auto w-full max-w-[720px]">
            {focus.modal}
            {composeOpen && me && (
                <div role="dialog" aria-modal="true" aria-label="New post" className="fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-4 pt-[10vh] backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) closeCompose(); }}>
                    <div className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-zinc-800" style={{ background: '#0A0B0D' }}>
                        <div className="flex items-center justify-between px-4 py-2">
                            <button type="button" onClick={closeCompose} aria-label="Close" className="h-9 w-9 rounded-full text-xl text-zinc-400 hover:bg-white/10">×</button>
                            <span className="text-sm font-semibold text-zinc-300">New post</span>
                            <span className="w-9" />
                        </div>
                        <FeedComposer key="compose" autoFocus handle={me} beforePost={viewer.ensureTerms} onPosted={(p) => { setPosts((prev) => mergePosts([p], prev)); closeCompose(); }} />
                    </div>
                </div>
            )}
            <div ref={headRef} className="sticky top-0 z-10 border-b border-zinc-900 bg-black/95 backdrop-blur">
                <div className="flex items-center gap-2 px-4 pt-3">
                    <h1 className="text-[20px] font-extrabold">Feed</h1>
                    <span className="text-[11px] text-zinc-600">public · on-chain</span>
                    {!agents && (
                        <div className="relative ml-auto" data-feed-source-menu="">
                            <button onClick={() => setSrcOpen((o) => !o)} aria-haspopup="menu" aria-expanded={srcOpen}
                                className="rounded-full border border-zinc-800 px-3 py-1 text-[12px] text-zinc-300 hover:border-zinc-600">
                                {filterLabel(filter)} ▾
                            </button>
                            {srcOpen && (
                                <div role="menu" className="absolute right-0 top-full z-20 mt-1 max-h-[60vh] w-52 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 py-1 shadow-xl">
                                    {(['all', 'outside'] as Filter[]).concat(SOURCES.filter((x) => x.id !== 'all').map((x) => x.id)).map((f) => (
                                        <button key={f} role="menuitemradio" aria-checked={filter === f}
                                            onClick={() => { setFilter(f); setSrcOpen(false); }}
                                            className={`block w-full px-3 py-2 text-left text-[13px] hover:bg-zinc-900 ${filter === f ? 'text-white' : 'text-zinc-400'} ${f === 'outside' ? 'border-b border-zinc-900' : ''}`}>
                                            {f === 'outside' ? <>bChat feed <span className="text-[11px] text-zinc-600">· all outside services</span></> : filterLabel(f)}
                                        </button>
                                    ))}
                                    <div className="border-t border-zinc-900 pt-1">
                                        {SOON.map((x) => (
                                            <span key={x.id} role="menuitem" aria-disabled="true" className="flex w-full cursor-default justify-between px-3 py-2 text-[13px] text-zinc-600">
                                                {x.label}<span className="text-[11px]">soon</span>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    {!agents && (
                        <div className="relative">
                            <button onClick={() => setSortOpen((o) => !o)} aria-haspopup="menu" aria-expanded={sortOpen}
                                className="rounded-full border border-zinc-800 px-3 py-1 text-[12px] text-zinc-300 hover:border-zinc-600">
                                {SORT_LABEL[sort]} ▾
                            </button>
                            {sortOpen && (
                                <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-40 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-xl">
                                    {(['latest', 'top', 'locked'] as Sort[]).map((s) => (
                                        <button key={s} role="menuitemradio" aria-checked={sort === s}
                                            onClick={() => { setSort(s); setSortOpen(false); }}
                                            className={`block w-full px-3 py-2 text-left text-[13px] hover:bg-zinc-900 ${sort === s ? 'text-white' : 'text-zinc-400'}`}>
                                            {SORT_LABEL[s]}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    <button onClick={() => { if (live) { setLiveOff(true); window.setTimeout(() => setLiveOff(false), 1500); } setLive((v) => !v); }} aria-pressed={live} title={live ? 'Stop live' : 'Live: the chain, games, Spaces and posts as they happen'}
                        className={`${agents ? 'ml-auto ' : ''}flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[12px] ${live ? 'border-red-500 bg-red-500/10 font-bold text-red-400 shadow-[0_0_10px_rgba(239,68,68,0.45)] hover:bg-red-500/20 active:bg-red-500/30' : 'border-zinc-800 text-zinc-400 hover:border-zinc-600 active:bg-zinc-900'}`}>
                        {live ? <><span aria-hidden className="h-2 w-2 rounded-full bg-red-500 motion-safe:animate-[bx-live-pulse_1s_ease-in-out_infinite]" />LIVE<span className="font-normal text-red-300/80">· ✕ stop</span></> : liveOff ? 'Live off' : 'Go live'}
                    </button>
                    <button onClick={() => (agents ? setAgentsGen((g) => g + 1) : void load(null, true))} title="Refresh" aria-label="Refresh"
                        className="rounded-full border border-zinc-800 px-2.5 py-1 text-[12px] text-zinc-400 hover:border-zinc-600">↻</button>
                    <FeedSettingsButton />
                </div>
                {!agents && <AppCarousel apps={SOURCES} active={filter} onPick={(id) => setFilter(id)} />}
                <div className="flex gap-1.5 overflow-x-auto px-4 py-2 [scrollbar-width:none]">
                    {me && (
                        <div role="radiogroup" aria-label="Show" data-feed-mode={mode} className="mr-1 flex shrink-0 rounded-full border border-zinc-800 p-0.5">
                            {FEED_MODES.map((m) => (
                                <button key={m.key} role="radio" aria-checked={mode === m.key} onClick={() => chooseMode(m.key)}
                                    className={`rounded-full px-2.5 py-0.5 text-[12px] transition-colors ${mode === m.key ? 'bg-white font-semibold text-black' : 'text-zinc-400 hover:text-zinc-200'}`}>
                                    {m.label}
                                </button>
                            ))}
                        </div>
                    )}
                    {!agents && SOURCES.map((s) => {
                        const active = filter === s.id;
                        const icon = s.id === 'all' ? null : SOURCE_REGISTRY[s.id].icon;
                        return (
                            <button key={s.id} onClick={() => setFilter(s.id)}
                                className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] transition-colors md:hidden ${active ? 'border-white bg-white text-black' : 'border-zinc-800 text-zinc-400 hover:border-zinc-600'}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {icon && <img src={icon} alt="" className="h-3.5 w-3.5 rounded-full" />}
                                {s.label}
                            </button>
                        );
                    })}
                    {me && !agents && (
                        <button onClick={() => setFilter('holdings')}
                            className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] transition-colors ${filter === 'holdings' ? 'border-white bg-white text-black' : 'border-zinc-800 text-zinc-400 hover:border-zinc-600'}`}>
                            Holdings
                        </button>
                    )}
                </div>
            </div>

            {me ? (
                <>
    <FeedComposer key={shareDraft ? 'share' : 'blank'} initialText={shareDraft} autoFocus={!!shareDraft} handle={me} beforePost={viewer.ensureTerms} onPosted={(p) => setPosts((prev) => mergePosts([p], prev))} />
                    <MoveFromXCard />
                </>
            ) : (
                <div className="border-b border-zinc-900 px-4 py-3 text-[13px] text-zinc-500">
                    <a href="/signin?next=/feed" className="text-white underline">Sign in</a> to post, like and reply.
                </div>
            )}

            {toast && (
                <button onClick={() => setToast('')} className="sticky top-24 z-20 mx-auto my-2 block rounded-full bg-zinc-800 px-4 py-1.5 text-[12px] text-white shadow-lg">{toast}</button>
            )}
            {viewer.termsModal}

            {live && <LiveCards muted={viewer.muted} hiddenLocal={viewer.hiddenLocal} filterStrong={!!langPrefs.filterStrong} />}
            {!live && (<>
            {agents && <AgentsFeed reload={agentsGen} />}
            {!agents && sort === 'locked' && locksLoading && (
                <p className="px-4 py-2 text-[11px] text-zinc-600">Reading locks…</p>
            )}
            {!agents && filter === 'holdings' && <HoldingsFeed />}
            {!agents && filter !== 'holdings' && shown.map((p) => (
                <PostCard key={p.txid} post={p} lock={locks[p.txid]} onOpen={openPost} sensitive={isSensitivePost(p)}
                    menu={p.external ? undefined : <PostMenu post={p} viewer={viewer} onDone={setToast} />}
                    actions={p.external ? <></> : <PostActions post={p} me={me} onReply={reply} beforeAct={viewer.ensureTerms} boost={boosts.get(p.txid.toLowerCase())} />} />
            ))}

            {!agents && error && (
                <div className="px-4 py-6 text-center text-sm">
                    <ErrorNotice message={error} className="text-red-400" />
                    <button onClick={() => void load(posts.length ? cursor : null, true)} className="mt-2 text-zinc-400 underline">Try again</button>
                </div>
            )}
            {!agents && notice && !error && (
                <p className="px-4 py-3 text-center text-[12px] text-zinc-500">{notice}</p>
            )}
            {!agents && filter !== 'holdings' && !error && !loading && !notice && shown.length === 0 && (
                <EmptyScene seed={`bchatx-${filter}`} title="Quiet here. For now." />
            )}
            </>)}
            <div ref={sentinel} className={`flex justify-center py-6 ${live || agents || filter === 'holdings' ? 'hidden' : ''}`}>
                {loading ? (
                    <span className="text-xs text-zinc-600">Loading…</span>
                ) : !error && !done && cursor && paging.paused && !notice ? (
                    <button onClick={() => { setPaging(FRESH_PAGING); void load(cursor, true); }}
                        className="rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400 hover:border-zinc-600">Load more</button>
                ) : done && posts.length > 0 ? (
                    <span className="text-xs text-zinc-700">You&apos;re all caught up.</span>
                ) : null}
            </div>
        </div>
        </FocusContext.Provider>
    );
}
