'use client';

/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';
import type { tweetFields } from '@/lib/tweet-card';

type Tweet = NonNullable<ReturnType<typeof tweetFields>>;

export default function TweetCard({ t, blurText = false, blurMedia = false, onShowMedia, className = '' }: {
    t: Tweet; blurText?: boolean; blurMedia?: boolean; onShowMedia?: () => void; className?: string;
}) {
    const [avatarGone, setAvatarGone] = useState(false);
    const [mediaGone, setMediaGone] = useState(false);
    return (
        <a href={t.href} target="_blank" rel="noopener noreferrer nofollow" onClick={(e) => e.stopPropagation()}
            className={`block overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 hover:border-zinc-700 ${className}`}>
            <div className="flex items-center gap-2">
                {t.avatar && !avatarGone ? (
                    <img src={t.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setAvatarGone(true)}
                        className="h-9 w-9 shrink-0 rounded-full bg-zinc-900 object-cover" />
                ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[14px] font-bold text-zinc-300">
                        {(t.name.trim()[0] || 'x').toUpperCase()}
                    </div>
                )}
                <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-[14px] font-semibold text-zinc-100">{t.name}</div>
                    <div className="truncate text-[12px] text-zinc-500">@{t.handle}</div>
                </div>
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-zinc-400" aria-label="X">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
            </div>
            {t.text && (
                <p aria-hidden={blurText} className={`${blurText ? 'select-none blur-sm' : ''} mt-2 line-clamp-6 whitespace-pre-line text-[14px] leading-snug text-zinc-200`}>
                    {t.text}
                </p>
            )}
            {t.media && !mediaGone && (
                <div className="relative mt-2 overflow-hidden rounded-xl">
                    <img src={t.media} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setMediaGone(true)}
                        className={`max-h-80 w-full bg-zinc-900 object-cover ${blurMedia ? 'blur-2xl' : ''}`} />
                    {blurMedia && onShowMedia && (
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); onShowMedia(); }}
                            className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/60 text-[12px] text-zinc-200">
                            <span className="font-semibold">Sensitive image</span>
                            <span className="text-zinc-400">Tap to show</span>
                        </button>
                    )}
                </div>
            )}
        </a>
    );
}
