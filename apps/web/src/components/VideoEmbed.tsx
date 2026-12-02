'use client';

import { useEffect, useState } from 'react';
import GiphyEmbed from '@/components/GiphyEmbed';
import LinkPreviewCard, { loadPreview } from '@/components/LinkPreviewCard';
import { giphyGif, pickPreviewUrl } from '@/lib/giphy-link';
import { extractUrls, type LinkPreview } from '@/lib/link-preview';
import {
    bareVideoUrls, EMBED_ALLOW, EMBED_SANDBOX, embedSrc, fileSrc, knownThumb, parseVideoLink, providerLabel, startLabel, type VideoLink,
} from '@/lib/video-embed';

export default function VideoEmbed({ video, blurred = false, compact = false, sealed = false }: {
    video: VideoLink; blurred?: boolean; compact?: boolean;
    sealed?: boolean;
}) {
    const [playing, setPlaying] = useState(false);
    const [shown, setShown] = useState(!blurred);
    const [preview, setPreview] = useState<LinkPreview | null>(null);
    const [thumbGone, setThumbGone] = useState(false);

    useEffect(() => {
        if (video.provider === 'file' || sealed) return;
        let alive = true;
        void loadPreview(video.url).then((p) => { if (alive) setPreview(p?.ok ? p : null); });
        return () => { alive = false; };
    }, [video.url, video.provider, sealed]);

    const thumb = thumbGone || sealed ? null : (knownThumb(video) ?? preview?.image_url ?? null);
    const title = preview?.title ?? null;
    const aspect = video.portrait ? 'aspect-[9/16] max-h-[70vh]' : 'aspect-video';
    const width = compact ? 'w-72 max-w-full' : 'w-full';
    const stop = (e: React.MouseEvent) => e.stopPropagation();

    if (video.provider === 'file') {
        return (
            <div className={`${width} overflow-hidden rounded-2xl border border-zinc-800 bg-black`} onClick={stop}>
                {shown ? (
                    <video src={fileSrc(video)} controls preload="metadata" playsInline className="block max-h-[60vh] w-full bg-black" />
                ) : (
                    <button type="button" onClick={() => setShown(true)} className="grid aspect-video w-full place-items-center text-[12px] text-zinc-300">
                        Sensitive video · tap to show
                    </button>
                )}
            </div>
        );
    }

    const src = embedSrc(video);
    return (
        <div className={`${width} overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950`} onClick={stop}>
            <div className={`relative ${aspect} w-full bg-black ${video.portrait ? 'mx-auto' : ''}`}>
                {playing && src ? (
                    <iframe
                        src={src}
                        title={title ?? `${providerLabel(video.provider)} video`}
                        className="absolute inset-0 h-full w-full"
                        sandbox={EMBED_SANDBOX}
                        allow={EMBED_ALLOW}
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => (shown ? setPlaying(true) : setShown(true))}
                        aria-label={shown ? `Play ${providerLabel(video.provider)} video${title ? `: ${title}` : ''}` : 'Show sensitive video'}
                        className="group absolute inset-0 block h-full w-full"
                    >
                        {thumb && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setThumbGone(true)}
                                className={`absolute inset-0 h-full w-full object-cover ${shown ? '' : 'blur-2xl'}`} />
                        )}
                        <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                        {shown ? (
                            <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/70 text-white ring-1 ring-white/20 transition group-hover:scale-105 group-hover:bg-[#d4a843] group-hover:text-black">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
                            </span>
                        ) : (
                            <span className="absolute inset-0 grid place-items-center text-[12px] font-semibold text-zinc-200">Sensitive video · tap to show</span>
                        )}
                        <span className="absolute bottom-2 left-2 right-2 flex items-end gap-2 text-left">
                            <span className="min-w-0 flex-1">
                                {title && shown && <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-white drop-shadow">{title}</span>}
                                <span className="text-[11px] text-zinc-300">
                                    {providerLabel(video.provider)}{video.live ? ' · Live' : ''}{video.start ? ` · from ${startLabel(video.start)}` : ''}{sealed ? ' · encrypted chat, nothing loads until you tap' : ''}
                                </span>
                            </span>
                        </span>
                    </button>
                )}
            </div>
        </div>
    );
}

export function MessageLinkPreview({ url, sealed = false }: { url: string; sealed?: boolean }) {
    const gif = giphyGif(url);
    if (gif) return <div className="mt-1"><GiphyEmbed gif={gif} sealed={sealed} /></div>;
    const v = parseVideoLink(url);
    if (v) return <div className="mt-1"><VideoEmbed video={v} compact sealed={sealed} /></div>;
    return sealed ? null : <LinkPreviewCard url={url} />;
}

export function messagePreviewUrl(urls: string[]): string | null {
    return pickPreviewUrl(urls);
}

export function messagePreviewUrlFor(text: string | null | undefined): string | null {
    return messagePreviewUrl([...extractUrls(text), ...bareVideoUrls(text)]);
}

export const isSealedMessage = (payload: unknown): boolean =>
    !!payload && typeof payload === 'object' && (payload as { e2ee?: unknown }).e2ee === true;
