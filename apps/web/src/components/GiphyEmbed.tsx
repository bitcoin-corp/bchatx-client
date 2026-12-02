'use client';

import { useCallback, useMemo, useState } from 'react';
import { giphyOnlyMessage, type GiphyGif } from '@/lib/giphy-link';

export const GIF_FRAME = 'max-w-[min(280px,100%)]';
export const GIF_IMG = 'block h-auto w-auto max-h-[260px] max-w-full rounded-[14px] object-contain';

export default function GiphyEmbed({ gif, sealed = false, link = true, onError, className = '' }: {
    gif: GiphyGif; sealed?: boolean; link?: boolean; onError?: () => void; className?: string;
}) {
    const [shown, setShown] = useState(!sealed);
    const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
    const fail = useCallback(() => { setState('error'); onError?.(); }, [onError]);
    const imgRef = useCallback((el: HTMLImageElement | null) => {
        if (el?.complete && el.naturalWidth > 0) setState('ok');
    }, []);

    if (state === 'error') return null;

    if (!shown) {
        return (
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setShown(true); }}
                onTouchStart={(e) => e.stopPropagation()}
                aria-label="Show GIF"
                data-gif-sealed=""
                className={`grid h-[120px] w-[200px] max-w-full place-items-center rounded-[14px] border border-white/10 bg-zinc-900/90 px-3 text-center transition-colors hover:border-white/20 ${className}`}
            >
                <span>
                    <span className="block text-[13px] font-semibold text-zinc-100">GIF · tap to show</span>
                    <span className="mt-1 block text-[11px] leading-snug text-zinc-400">Encrypted chat: nothing loads until you tap</span>
                </span>
            </button>
        );
    }

    const img = (
        // eslint-disable-next-line @next/next/no-img-element -- a remote GIPHY GIF; next/image would re-encode it and drop the animation
        <img
            ref={imgRef}
            src={gif.src}
            alt="GIF"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setState('ok')}
            onError={fail}
            className={`${GIF_IMG} ${state === 'loading' ? 'min-h-[120px] min-w-[160px] animate-pulse bg-white/[0.06]' : ''}`}
        />
    );
    return link ? (
        <a
            href={gif.page}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Open on GIPHY"
            data-gif={gif.id}
            className={`inline-block ${GIF_FRAME} rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 ${className}`}
        >
            {img}
        </a>
    ) : (
        <span data-gif={gif.id} className={`block ${GIF_FRAME} ${className}`}>{img}</span>
    );
}

export function useGifOnly(text: string | null | undefined): { gif: GiphyGif | null; onGifError: () => void } {
    const gif = useMemo(() => giphyOnlyMessage(text), [text]);
    const [broken, setBroken] = useState<string | null>(null);
    const onGifError = useCallback(() => setBroken(gif?.id ?? null), [gif]);
    return { gif: gif && broken !== gif.id ? gif : null, onGifError };
}
