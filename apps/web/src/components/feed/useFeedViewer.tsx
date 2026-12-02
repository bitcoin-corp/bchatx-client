'use client';

import ErrorNotice from '@/components/ErrorNotice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FEED_TERMS, FEED_TERMS_VERSION } from '@/lib/feed/moderation';

const HIDDEN = 'bchat.feed.hidden.v1';

export interface FeedViewer {
    me: string | null;
    loaded: boolean;
    muted: ReadonlySet<string>;
    hiddenLocal: ReadonlySet<string>;
    ensureTerms: () => Promise<boolean>;
    mute: (key: string, kind: 'mute' | 'block', txid?: string) => Promise<string | null>;
    hideLocal: (txid: string) => void;
    termsModal: React.ReactNode;
}

export function useFeedViewer(): FeedViewer {
    const [me, setMe] = useState<string | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [accepted, setAccepted] = useState(false);
    const [muted, setMuted] = useState<Set<string>>(new Set());
    const [hiddenLocal, setHiddenLocal] = useState<Set<string>>(new Set());
    const [asking, setAsking] = useState(false);
    const [termsError, setTermsError] = useState('');
    const resolver = useRef<((ok: boolean) => void) | null>(null);

    useEffect(() => {
        let live = true;
        try { const h = JSON.parse(localStorage.getItem(HIDDEN) || '[]') as string[]; queueMicrotask(() => live && setHiddenLocal(new Set(h))); } catch {  }
        fetch('/api/feed/me', { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .then((b: { handle?: string; termsAccepted?: boolean; mutes?: { key: string }[] } | null) => {
                if (!live) return;
                if (b?.handle) {
                    setMe(b.handle);
                    setAccepted(!!b.termsAccepted);
                    setMuted(new Set((b.mutes || []).map((m) => m.key)));
                }
                setLoaded(true);
            })
            .catch(() => live && setLoaded(true));
        return () => { live = false; };
    }, []);

    const ensureTerms = useCallback(async () => {
        if (accepted) return true;
        setTermsError('');
        setAsking(true);
        return new Promise<boolean>((resolve) => { resolver.current = resolve; });
    }, [accepted]);

    const answer = async (ok: boolean) => {
        if (!ok) { setAsking(false); resolver.current?.(false); resolver.current = null; return; }
        const res = await fetch('/api/feed/terms', {
            method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ version: FEED_TERMS_VERSION }),
        }).catch(() => null);
        if (!res?.ok) {
            const b = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
            setTermsError(b?.error || 'Could not record that. Try again.');
            return;
        }
        setAccepted(true);
        setAsking(false);
        resolver.current?.(true);
        resolver.current = null;
    };

    const mute = useCallback(async (key: string, kind: 'mute' | 'block', txid?: string) => {
        const res = await fetch('/api/feed/mutes', {
            method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key, kind, txid }),
        }).catch(() => null);
        const b = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
        if (!res?.ok) return b?.error || 'Could not save that.';
        setMuted((m) => new Set(m).add(key));
        return null;
    }, []);

    const hideLocal = useCallback((txid: string) => {
        setHiddenLocal((h) => {
            const n = new Set(h).add(txid);
            try { localStorage.setItem(HIDDEN, JSON.stringify([...n].slice(-2000))); } catch {  }
            return n;
        });
    }, []);

    const termsModal = asking ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center">
            <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#F5C542]/25 bg-[#0B0A08] p-6 shadow-[0_0_60px_rgba(245,197,66,0.08)]">
                <div className="flex items-center gap-2.5">
                    <svg viewBox="23 8 74 100" className="h-6 w-6" aria-hidden="true">
                        <mask id="terms-b-hole"><rect width="140" height="140" fill="#fff" /><circle cx="60" cy="72" r="15" fill="#000" /></mask>
                        <g fill="#F5C542" mask="url(#terms-b-hole)"><polygon points="45,12 45,76 27,76 27,30" /><circle cx="60" cy="72" r="33" /></g>
                    </svg>
                    <span className="text-[15px] font-extrabold tracking-tight text-white">bChat<span className="text-[#F5C542]">X</span></span>
                </div>
                <h2 className="mt-4 text-[22px] font-extrabold tracking-tight text-white">Before you post</h2>
                <ul className="mt-4 space-y-2.5">
                    {FEED_TERMS.map((t, i) => (
                        <li key={t} className="flex gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-3 text-[13px] leading-snug text-zinc-300">
                            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#F5C542]/15 text-[11px] font-bold text-[#F5C542]">{i + 1}</span>
                            <span>{t}</span>
                        </li>
                    ))}
                </ul>
                <p className="mt-4 text-[12px] text-zinc-500">
                    Full terms: <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-[#F5C542] underline-offset-2 hover:underline">bChatX terms of use</a>
                </p>
                {termsError && <ErrorNotice message={termsError} className="mt-2 text-[12px] text-red-400" />}
                <div className="mt-5 flex gap-2">
                    <button onClick={() => void answer(false)} className="flex-1 rounded-full border border-white/10 py-2.5 text-[14px] font-semibold text-zinc-300 hover:bg-white/5">Not now</button>
                    <button onClick={() => void answer(true)} className="flex-1 rounded-full bg-[#F5C542] py-2.5 text-[14px] font-bold text-black hover:bg-[#FFD24D]">I agree</button>
                </div>
            </div>
        </div>
    ) : null;

    return { me, loaded, muted, hiddenLocal, ensureTerms, mute, hideLocal, termsModal };
}
