'use client';

import { useEffect, useState } from 'react';
import type { LinkPreview } from '@/lib/link-preview';
import TweetCard from '@/components/TweetCard';
import { isSquareish, tweetFields } from '@/lib/tweet-card';

const CACHE = new Map<string, Promise<LinkPreview | null>>();

export function loadPreview(url: string): Promise<LinkPreview | null> {
    const hit = CACHE.get(url);
    if (hit) return hit;
    const p = fetch(`/api/bitsign/unfurl?url=${encodeURIComponent(url)}`, { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { previews?: LinkPreview[] } | null) => j?.previews?.[0] ?? null)
        .catch(() => null);
    CACHE.set(url, p);
    return p;
}

function hostOf(url: string): string {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

export default function LinkPreviewCard({ url }: { url: string }) {
    const [preview, setPreview] = useState<LinkPreview | null>(null);
    const [thumb, setThumb] = useState(false);

    useEffect(() => {
        let alive = true;
        loadPreview(url).then((p) => { if (alive) setPreview(p); });
        return () => { alive = false; };
    }, [url]);

    if (!preview || !preview.ok) return null;

    const href = preview.final_url || url;
    const host = hostOf(href);
    const site = preview.site_name || host;
    const tweet = tweetFields(preview);
    if (tweet) return <TweetCard t={tweet} className="mt-1 w-full max-w-sm" />;

    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="mt-1 block w-full max-w-sm overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 transition-colors hover:border-zinc-700 hover:bg-zinc-900"
        >
            {preview.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={preview.image_url}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onLoad={(e) => { if (isSquareish(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)) setThumb(true); }}
                    className={thumb ? 'float-left m-2 h-14 w-14 rounded-lg bg-zinc-950 object-cover' : 'h-36 w-full bg-zinc-950 object-cover'}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
            )}
            <div className="px-3 py-2">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
                    {preview.favicon_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={preview.favicon_url}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-3.5 w-3.5 shrink-0 rounded-sm"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                    )}
                    <span className="truncate">{site}</span>
                </div>
                {preview.title && (
                    <div className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-zinc-100">
                        {preview.title}
                    </div>
                )}
                {preview.description && (
                    <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-zinc-400">
                        {preview.description}
                    </div>
                )}
            </div>
        </a>
    );
}
