'use client';

import { useEffect, useState } from 'react';
import { useHydrated } from '@/lib/use-client-snapshot';
import { RECORDING_GREEN_ROOM, recElapsed, type PublicRecordingFlag } from '@/lib/space-recording-rules';

export function RecBadge({ startedAt, small }: { startedAt?: string | null; small?: boolean }) {
    const hydrated = useHydrated();
    const [ticked, setNow] = useState<number | null>(null);
    const now = hydrated ? ticked : null;
    useEffect(() => {
        if (!startedAt) return;
        const t = setInterval(() => setNow(Date.now()), 1_000);
        return () => clearInterval(t);
    }, [startedAt]);
    const elapsed = now === null ? null : recElapsed(startedAt, now);
    return (
        <span
            role="status"
            aria-label={elapsed ? `Recording, ${elapsed}` : 'Recording'}
            title={RECORDING_GREEN_ROOM}
            data-space-rec=""
            className={`inline-flex items-center gap-1.5 rounded-full border border-red-500/70 bg-red-950/80 font-extrabold uppercase tracking-widest text-red-300 tabular-nums ${small ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'}`}
        >
            <span data-space-live-dot="" className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500 text-red-500" />
            Rec{elapsed ? <span className="font-semibold normal-case tracking-normal">{elapsed}</span> : null}
        </span>
    );
}

export function RecNotice({ className = '' }: { className?: string }) {
    return (
        <p data-space-rec-notice="" className={`flex items-center gap-2 text-xs text-red-300 ${className}`}>
            <span aria-hidden className="text-red-500">●</span>{RECORDING_GREEN_ROOM}
        </p>
    );
}

export function SpaceRecFlag({ slug }: { slug: string }) {
    const [rec, setRec] = useState<PublicRecordingFlag | null>(null);
    useEffect(() => {
        let stop = false;
        const load = () => fetch(`/api/bitsign/space-pages/${slug}/watch`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (!stop) setRec(d?.recording ?? null); })
            .catch(() => {});
        void load();
        const t = setInterval(load, 10_000);
        return () => { stop = true; clearInterval(t); };
    }, [slug]);
    if (!rec?.active) return null;
    return (
        <div className="mt-2 flex flex-col gap-1.5">
            <RecBadge startedAt={rec.started_at} />
            <RecNotice />
        </div>
    );
}
