'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BchatxApiError, canonicalTicker, createBchatxClient, mergeRoomMessages, type PublicRoomMessage } from '@bchatx/feed';
import { MessageRow } from './MessageRow.tsx';
import { dayLabel, safeLinkUrl } from './format.ts';

export interface PublicRoomProps {
    ticker: string;
    /** bChatX API origin. '' = same origin (an app that proxies /api to bChatX). */
    apiBase?: string;
    /** Where "Join on bChatX" points when the server gives no join link. */
    bchatxOrigin?: string;
    /** How often to poll for new messages, ms. Default 5000 (the API's own cache window). */
    pollMs?: number;
}

type Status =
    | { kind: 'loading' }
    | { kind: 'ready' }
    | { kind: 'closed'; reason: 'not_found' | 'not_public' | 'bad_ticker' }
    | { kind: 'error'; message: string };

const PAGE = 30;

/**
 * A room as a signed-out reader sees it, through bChatX's public read API. Read-only: posting needs a
 * bChatX account, so the composer is a link to the room on bChatX.
 */
export function PublicRoom({ ticker, apiBase = '', bchatxOrigin = 'https://www.bchatx.com', pollMs = 5000 }: PublicRoomProps) {
    const client = useMemo(() => createBchatxClient({ baseUrl: apiBase }), [apiBase]);
    const t = canonicalTicker(ticker);
    const [status, setStatus] = useState<Status>(t ? { kind: 'loading' } : { kind: 'closed', reason: 'bad_ticker' });
    const [name, setName] = useState<string | null>(null);
    const [joinUrl, setJoinUrl] = useState<string | null>(null);
    const [messages, setMessages] = useState<PublicRoomMessage[]>([]);
    const [older, setOlder] = useState<string | null>(null);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const latest = useRef<string | null>(null);
    const endRef = useRef<HTMLDivElement | null>(null);
    const stick = useRef(true);

    const fail = useCallback((e: unknown) => {
        if (e instanceof BchatxApiError && (e.code === 'not_found' || e.code === 'not_public')) {
            setStatus({ kind: 'closed', reason: e.code });
        } else if (e instanceof BchatxApiError && e.status === 429) {
            setStatus({ kind: 'error', message: 'Too many requests. Trying again shortly.' });
        } else {
            setStatus({ kind: 'error', message: 'Could not reach bChatX. Trying again shortly.' });
        }
    }, []);

    // First page.
    useEffect(() => {
        if (!t) return;
        let live = true;
        setStatus({ kind: 'loading' });
        setMessages([]);
        latest.current = null;
        client.roomMessages(t, { limit: PAGE }).then((p) => {
            if (!live) return;
            setName(p.name);
            setJoinUrl(safeLinkUrl(p.joinUrl));
            setMessages(mergeRoomMessages([], p.messages));
            setOlder(p.nextCursor);
            latest.current = p.latestCursor;
            setStatus({ kind: 'ready' });
        }).catch((e) => { if (live) fail(e); });
        return () => { live = false; };
    }, [client, t, fail]);

    // Poll for newer messages while the tab is visible.
    useEffect(() => {
        if (!t || status.kind === 'closed' || status.kind === 'loading') return;
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const tick = async () => {
            if (stopped) return;
            let wait = pollMs;
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                try {
                    const p = latest.current
                        ? await client.roomMessages(t, { since: latest.current, limit: 50 })
                        : await client.roomMessages(t, { limit: PAGE });
                    if (p.messages.length) setMessages((cur) => mergeRoomMessages(cur, p.messages));
                    if (p.latestCursor) latest.current = p.latestCursor;
                    setStatus((s) => (s.kind === 'error' ? { kind: 'ready' } : s));
                } catch (e) {
                    fail(e);
                    if (e instanceof BchatxApiError && e.retryAfter) wait = Math.max(wait, e.retryAfter * 1000);
                    else wait = Math.max(wait, 15_000);
                }
            }
            if (!stopped) timer = setTimeout(tick, wait);
        };
        timer = setTimeout(tick, pollMs);
        return () => { stopped = true; if (timer) clearTimeout(timer); };
    }, [client, t, pollMs, status.kind, fail]);

    // Keep the view pinned to the newest message unless the reader scrolled up.
    useEffect(() => {
        if (stick.current) endRef.current?.scrollIntoView({ block: 'end' });
    }, [messages.length]);

    const loadOlder = async () => {
        if (!t || !older || loadingOlder) return;
        setLoadingOlder(true);
        stick.current = false;
        try {
            const p = await client.roomMessages(t, { limit: PAGE, before: older });
            setMessages((cur) => mergeRoomMessages(cur, p.messages));
            setOlder(p.nextCursor);
        } catch (e) {
            fail(e);
        } finally {
            setLoadingOlder(false);
        }
    };

    const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
    const join = joinUrl || (t ? `${bchatxOrigin.replace(/\/+$/, '')}/r/${t}` : bchatxOrigin);

    return (
        <section className="mx-auto flex h-[calc(100svh-var(--app-nav-h))] max-w-3xl flex-col" aria-label={`Room ${t ?? ticker}`}>
            <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
                <div className="min-w-0">
                    <h1 className="overflow-hidden text-ellipsis whitespace-nowrap text-base font-semibold">{name || (t ? `$${t}` : 'Room')}</h1>
                    <p className="text-xs text-white/50">Public room · read-only here</p>
                </div>
                <a href={join} rel="noopener" className="ml-auto shrink-0 rounded-full bg-amber-400 px-3 py-1.5 text-sm font-semibold text-black hover:bg-amber-300">
                    Join on bChatX
                </a>
            </header>

            <div
                className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"
                onScroll={(e) => {
                    const el = e.currentTarget;
                    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                }}
            >
                {status.kind === 'loading' ? <p className="py-10 text-center text-sm text-white/50">Loading messages…</p> : null}
                {status.kind === 'closed' ? (
                    <div className="py-10 text-center text-sm text-white/60">
                        <p>{status.reason === 'bad_ticker' ? 'That is not a room name.' : 'This room is not open to public reading.'}</p>
                        <p className="mt-2">Rooms need a bChatX sign-in unless bChatX has opened them to the public.</p>
                        <a href={join} rel="noopener" className="mt-4 inline-block text-amber-300 underline">Open it on bChatX</a>
                    </div>
                ) : null}
                {status.kind === 'error' ? <p role="status" className="py-3 text-center text-xs text-amber-300">{status.message}</p> : null}

                {older && status.kind !== 'closed' ? (
                    <div className="py-3 text-center">
                        <button type="button" onClick={loadOlder} disabled={loadingOlder} className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/70 hover:text-white disabled:opacity-50">
                            {loadingOlder ? 'Loading…' : 'Load older messages'}
                        </button>
                    </div>
                ) : null}

                {status.kind === 'ready' && messages.length === 0 ? (
                    <p className="py-10 text-center text-sm text-white/50">No public messages yet.</p>
                ) : null}

                <ol className="flex flex-col">
                    {messages.map((m, i) => {
                        const prev = messages[i - 1];
                        const newDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
                        const first = newDay || prev.author.handle !== m.author.handle;
                        return (
                            <li key={m.id}>
                                {newDay ? <div className="my-3 text-center text-[11px] uppercase tracking-wide text-white/40">{dayLabel(m.createdAt)}</div> : null}
                                <MessageRow message={m} first={first} replyTo={m.replyTo ? byId.get(m.replyTo) ?? null : null} />
                            </li>
                        );
                    })}
                </ol>
                <div ref={endRef} />
            </div>
        </section>
    );
}
