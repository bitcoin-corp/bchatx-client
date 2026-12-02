'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguagePrefs } from '@/components/feed/useLanguagePrefs';
import { FILTER_NOTE } from '@/lib/feed/language';
import { boostAvailable } from '@/lib/feed/boost';

export function FeedSettingsPanel({ onClose }: { onClose?: () => void }) {
    const lang = useLanguagePrefs();
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!onClose) return;
        const away = (e: MouseEvent) => { const t = e.target as HTMLElement; if (ref.current && !ref.current.contains(t) && !t.closest?.('[data-feed-settings-toggle]')) onClose(); };
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('mousedown', away);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
    }, [onClose]);
    const row = (k: 'filterStrong' | 'showExternalImages' | 'hideBoosted', label: React.ReactNode, hint: string) => (
        <label className="flex cursor-pointer items-start gap-2 px-3 py-2 hover:bg-zinc-900">
            <input type="checkbox" checked={lang[k]} onChange={() => lang.toggle(k)} className="mt-0.5 accent-white" />
            <span><span className="block text-[13px] text-zinc-200">{label}</span><span className="block text-[11px] text-zinc-500">{hint}</span></span>
        </label>
    );
    return (
        <div ref={ref} role="dialog" aria-label="Feed settings" onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 py-1 text-left shadow-xl">
            <p className="px-3 pt-1 text-[11px] uppercase tracking-wide text-zinc-500">Language</p>
            {row('filterStrong', 'Filter strong language', 'Blur swearing behind “Show anyway”.')}
            <p className="px-3 pt-2 text-[11px] uppercase tracking-wide text-zinc-500">Sources</p>
            <label className="flex cursor-pointer items-start gap-2 px-3 py-2 hover:bg-zinc-900">
                <input type="checkbox" checked={!lang.hideTwetch} onChange={() => lang.toggle('hideTwetch')} className="mt-0.5 accent-white" />
                <span><span className="block text-[13px] text-zinc-200">Show Twetch posts</span><span className="block text-[11px] text-zinc-500">In All. Twetch isn&rsquo;t moderated by bChatX.</span></span>
            </label>
            {row('showExternalImages', 'Show images from other apps', 'Otherwise images from Twetch, Treechat, Peck and others wait behind “Tap to show”.')}
            {boostAvailable() && (
                <>
                    <p className="px-3 pt-2 text-[11px] uppercase tracking-wide text-zinc-500">Boosts</p>
                    {row('hideBoosted', 'Hide boosted posts', 'Leave out posts someone paid to boost.')}
                </>
            )}
            <p className="px-3 pb-2 pt-1 text-[11px] text-zinc-500">Posts with slurs are always blurred: tap &ldquo;Show anyway&rdquo; to read one. {FILTER_NOTE}</p>
        </div>
    );
}

export default function FeedSettingsButton() {
    const [open, setOpen] = useState(false);
    return (
        <div className="relative">
            <button data-feed-settings-toggle onClick={() => setOpen((o) => !o)} title="Feed settings" aria-label="Feed settings" aria-haspopup="dialog" aria-expanded={open}
                className="rounded-full border border-zinc-800 px-2.5 py-1 text-[12px] text-zinc-400 hover:border-zinc-600">⚙</button>
            {open && <FeedSettingsPanel onClose={() => setOpen(false)} />}
        </div>
    );
}
