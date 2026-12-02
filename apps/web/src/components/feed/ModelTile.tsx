'use client';

import { createElement, useEffect, useState } from 'react';
import type { FeedMedia } from '@/lib/feed/media';

let viewerReady: Promise<unknown> | null = null;
const loadViewer = () => (viewerReady ??= import('@google/model-viewer'));

export default function ModelTile({ m, title, href }: { m: FeedMedia; title: string; href: string | null }) {
    const [state, setState] = useState<'idle' | 'loading' | 'shown' | 'error'>('idle');
    useEffect(() => {
        if (state !== 'loading') return;
        let live = true;
        loadViewer().then(() => { if (live) setState('shown'); }, () => { if (live) setState('error'); });
        return () => { live = false; };
    }, [state]);
    const box = 'relative block aspect-square w-full overflow-hidden rounded-2xl border border-zinc-900 bg-[radial-gradient(circle_at_50%_40%,#1f2937,#09090b)]';
    if (state === 'shown') {
        return createElement('model-viewer', {
            src: m.src, alt: title, 'camera-controls': true, 'auto-rotate': true, 'touch-action': 'pan-y',
            'interaction-prompt': 'none', loading: 'eager', class: box,
            style: { width: '100%', height: 'auto', aspectRatio: '1 / 1', background: 'transparent' },
            onError: () => setState('error'),
        });
    }
    if (state === 'error') {
        return (
            <div className={`${box} flex flex-col items-center justify-center gap-1 text-center text-[12px] text-zinc-400`}>
                <span>Couldn&apos;t load this 3D model.</span>
                {href && <a href={href} target="_blank" rel="noopener noreferrer" className="text-zinc-200 underline">Open it ↗</a>}
            </div>
        );
    }
    return (
        <button type="button" onClick={() => setState('loading')} className={`${box} flex flex-col items-center justify-center gap-2 text-zinc-200`}
            aria-label={`View ${title} in 3D`}>
            <svg aria-hidden width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
                <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" /><path d="M3 7l9 5 9-5M12 12v10" />
            </svg>
            <span className="max-w-[85%] truncate text-[13px] font-semibold">{title}</span>
            <span className="rounded-full border border-zinc-700 px-2.5 py-0.5 text-[11px] text-zinc-300">{state === 'loading' ? 'Loading…' : 'Tap to view in 3D'}</span>
        </button>
    );
}
