'use client';

import { localCrosspostStore, twetchPostUrl } from '@/lib/feed/twetch-crosspost';
import MotionImg from '@/components/MotionImg';
import { useEffect, useRef, useState } from 'react';
import { authorHref } from '@/lib/feed/author-href';
import AgentBAvatar from '@/components/AgentBAvatar';
import { loadPreview } from '@/components/LinkPreviewCard';
import TweetCard from '@/components/TweetCard';
import { isSquareish, tweetFields } from '@/lib/tweet-card';
import VideoEmbed from '@/components/VideoEmbed';
import FeedClip from '@/components/reel/FeedClip';
import ModelTile from '@/components/feed/ModelTile';
import SpacePostCard from '@/components/feed/SpacePostCard';
import { stripTco } from '@/lib/feed/reel';
import { parseVideoLink } from '@/lib/video-embed';
import type { LinkPreview } from '@/lib/link-preview';
import { socialLabel } from '@/lib/feed/authors';
import { firstCardUrl } from '@/lib/feed/link-card';
import { matchesNsfw } from '@/lib/feed/nsfw';
import { externalLabel, externalPostUrl } from '@/lib/feed/external-urls';
import { FILTER_NOTE, languageOf, languageView, nameView, worstLanguage } from '@/lib/feed/language';
import { useLanguagePrefs } from '@/components/feed/useLanguagePrefs';
import { FeedSettingsPanel } from '@/components/feed/FeedSettings';
import { formatLocked, type LockSummary } from '@/lib/feed/locks';
import type { FeedMedia, LinkEmbed } from '@/lib/feed/media';
import { avatarSeed, feedTimeLabel, shortAddress, sourceLabel, sourceUrl, type FeedPost } from '@/lib/feed/post';
import { SOURCE_REGISTRY } from '@/lib/feed/sources';
import InSpaceRing from '@/components/spaces/InSpaceRing';
import { officialAuthorFor } from '@/lib/profile-live-rules';
import PlusBadge from '@/components/PlusBadge';
import PaidPostPanel, { PaidBadge } from '@/components/feed/PaidPostPanel';
import { paidPostsEnabled } from '@/lib/feed/paid-post';
import AgentBadge from '@/components/AgentBadge';
import { badgeEligible } from '@/lib/bchatx-plus-perks';
import { bavatarSrc } from '@/lib/bavatar/url';
import VerifiedPfpFrame, { hexImgStyle } from '@/components/VerifiedPfpFrame';
import BotAvatar from '@/components/bbot/BotAvatar';
import { botOwnerOf } from '@/lib/bbot-set';
import { useFocusOpen } from '@/components/feed/FocusModal';

const hue = (seed: string) => {
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    return h % 360;
};

export function authorHandle(post: FeedPost): string {
    const a = post.author;
    if (a.handle) return `@${a.handle}`;
    if (post.source === 'treechat') return `@${a.name}`;
    if (a.address.startsWith('twetch:')) return `@${a.address.slice(7)}`;
    return a.address ? shortAddress(a.address) : '';
}

export function Avatar({ post, size = 40 }: { post: FeedPost; size?: number }) {
    const [broken, setBroken] = useState(false);
    const a = post.author;
    const ring = post.source === 'treechat' ? 'ring-2 ring-emerald-500' : 'ring-1 ring-zinc-800';
    if (a.brand === 'b' && !a.avatar && !a.handle) return <AgentBAvatar size={size} title={a.name} />;
    const botOwner = botOwnerOf(a.handle, a.agent);
    if (botOwner) return <BotAvatar owner={botOwner} size={size} />;
    const src = a.avatar || bavatarSrc(a.handle || avatarSeed(a, post.source));
    if (a.verifiedPfp && a.avatar && src === a.avatar && !broken) {
        const inner = size - Math.max(2, Math.round(size / 20)) * 2;
        return (
            <VerifiedPfpFrame size={size}>
                <MotionImg motion="list" src={src} alt="" width={inner} height={inner} loading="lazy" onError={() => setBroken(true)}
                    className="shrink-0 object-cover bg-zinc-900" style={hexImgStyle(inner)} />
            </VerifiedPfpFrame>
        );
    }
    if (src && !broken) {
        return (
            <MotionImg motion="list" src={src} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)}
                className={`shrink-0 rounded-full object-cover bg-zinc-900 ${ring}`} style={{ width: size, height: size }} />
        );
    }
    const h = hue(avatarSeed(a, post.source));
    return (
        <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${ring}`}
            style={{ width: size, height: size, background: `hsl(${h} 45% 32%)`, fontSize: size * 0.42 }}>
            {(a.name.trim()[0] ?? '?').toUpperCase()}
        </span>
    );
}

function AlsoOnTwetch({ txid }: { txid: string }) {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        const r = localCrosspostStore.get(txid);
        if (r?.state === 'posted') queueMicrotask(() => setUrl(twetchPostUrl(r.twetchTxid)));
    }, [txid]);
    if (!url) return null;
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="The copy on Twetch"
            className="flex shrink-0 items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SOURCE_REGISTRY.twetch.icon} alt="" width={12} height={12} className="h-3 w-3 rounded-full" />
            also on Twetch
        </a>
    );
}

export function SourceBadge({ post }: { post: FeedPost }) {
    const info = SOURCE_REGISTRY[post.source];
    return (
        <span className="inline-flex max-w-[9rem] shrink-0 items-center gap-1 rounded-full border border-zinc-800 bg-zinc-950 py-0.5 pl-0.5 pr-2 text-[10px] font-medium text-zinc-300">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.icon} alt="" width={14} height={14} className="h-3.5 w-3.5 rounded-full" />
            <span className="truncate">{sourceLabel(post.app)}</span>
        </span>
    );
}

export function MediaBlock({ media, sensitive = false, external = false, clip, onPlay, onFocus, large = false }: {
    media: FeedMedia[]; sensitive?: boolean; external?: boolean; clip?: { title: string; href: string | null; site: string };
    onPlay?: () => void;
    onFocus?: () => void;
    large?: boolean;
}) {
    const [shown, setShown] = useState(!sensitive && (!external || !!clip));
    const images = media.filter((m) => m.kind === 'image');
    const models = media.filter((m) => m.kind === 'model');
    const av = media.filter((m) => m.kind !== 'image' && m.kind !== 'model');
    return (
        <div className="relative mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className={shown ? '' : 'pointer-events-none select-none blur-2xl'} aria-hidden={!shown}>
                {images.length > 0 && (
                    <div className={`grid gap-1 overflow-hidden rounded-2xl border border-zinc-900 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {images.slice(0, 4).map((m, i) => <FeedImage key={i} m={m} single={images.length === 1} onFocus={onFocus} large={large} />)}
                    </div>
                )}
                {models.length > 0 && (
                    <div className={`grid gap-1 ${models.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}>
                        {models.slice(0, 3).map((m, i) => <ModelTile key={i} m={m} title={clip?.title ?? '3D model'} href={clip?.href ?? null} />)}
                    </div>
                )}
                {av.map((m, i) =>
                    m.kind === 'video' && onPlay ? (
                        <FeedClip key={i} m={m} title={clip?.title ?? ''} onPlay={onPlay} />
                    ) : m.kind === 'video' && clip ? (
                        <ClipTile key={i} m={m} {...clip} />
                    ) : m.kind === 'video' ? (
                        <video key={i} src={m.src} poster={m.poster ?? undefined} controls preload="none" playsInline
                            className="max-h-[60vh] w-full rounded-2xl border border-zinc-900 bg-black" />
                    ) : (
                        <audio key={i} src={m.src} controls preload="none" className="w-full" />
                    ),
                )}
            </div>
            {!shown && (
                <button onClick={() => setShown(true)}
                    className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-2xl bg-black/60 text-center text-[12px] text-zinc-200">
                    <span className="font-semibold">{sensitive ? 'Sensitive media' : 'Image from another app'}</span>
                    <span className="text-zinc-400">Tap to show</span>
                </button>
            )}
        </div>
    );
}

function ClipTile({ m, title, href, site }: { m: FeedMedia; title: string; href: string | null; site: string }) {
    const [state, setState] = useState<'poster' | 'play' | 'error'>('poster');
    const [posterOk, setPosterOk] = useState(true);
    const poster = m.poster ?? m.thumb;
    const [near, setNear] = useState(false);
    const [frame, setFrame] = useState(false);
    const ref = useRef<HTMLButtonElement>(null);
    const needFrame = !(poster && posterOk);
    useEffect(() => {
        const el = ref.current;
        if (!needFrame || near || !el) return;
        const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '200px' });
        io.observe(el);
        return () => io.disconnect();
    }, [needFrame, near]);
    const box = 'relative block aspect-video w-full overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950';
    if (state === 'play') {
        return (
            <video src={m.src} poster={poster ?? undefined} controls autoPlay preload="auto" playsInline
                onError={() => setState('error')}
                className="max-h-[60vh] w-full rounded-2xl border border-zinc-900 bg-black" />
        );
    }
    if (state === 'error') {
        return (
            <div className={`${box} flex flex-col items-center justify-center gap-1 text-center text-[12px] text-zinc-400`}>
                <span>This clip didn&apos;t load.</span>
                {href && <a href={href} target="_blank" rel="noopener noreferrer" className="text-zinc-200 underline">Watch on {site} ↗</a>}
            </div>
        );
    }
    return (
        <button ref={ref} type="button" onClick={() => setState('play')} aria-label={`Play: ${title}`} className={`${box} group text-left`}>
            {poster && posterOk ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={poster} alt="" loading="lazy" decoding="async" onError={() => setPosterOk(false)}
                    className="h-full w-full object-cover" />
            ) : (
                <span className={`flex h-full w-full flex-col justify-end bg-gradient-to-br from-zinc-800 via-zinc-900 to-black p-4 ${frame ? 'invisible' : ''}`}>
                    <span className="text-[11px] uppercase tracking-widest text-zinc-500">{site}</span>
                    <span className="line-clamp-3 text-[17px] font-semibold leading-snug text-white">{title}</span>
                </span>
            )}
            {needFrame && near && (
                <video src={`${m.src}#t=0.5`} muted playsInline preload="metadata" aria-hidden
                    onLoadedData={() => setFrame(true)}
                    className={`absolute inset-0 h-full w-full object-cover ${frame ? '' : 'opacity-0'}`} />
            )}
            <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-2xl text-white ring-1 ring-white/30 transition group-hover:bg-black/80">▶</span>
            </span>
        </button>
    );
}

function FeedImage({ m, single, onFocus, large = false }: { m: FeedMedia; single: boolean; onFocus?: () => void; large?: boolean }) {
    const [src, setSrc] = useState(large ? m.src : m.thumb ?? m.src);
    const [gone, setGone] = useState(false);
    if (gone) return null;
    const img = (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading={large ? 'eager' : 'lazy'} decoding="async" draggable={false}
            className={`w-full ${large ? (single ? 'max-h-[72vh] object-contain' : 'aspect-square object-cover') : single ? 'max-h-[60vh] object-cover' : 'aspect-square object-cover'}`}
            onError={() => (src !== m.src ? setSrc(m.src) : setGone(true))} />
    );
    if (onFocus) {
        return (
            <button type="button" onClick={(e) => { e.stopPropagation(); onFocus(); }} aria-label="Open image in focus view"
                className="block w-full cursor-zoom-in bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60">
                {img}
            </button>
        );
    }
    return <a href={m.src} target="_blank" rel="noopener noreferrer" className="block bg-zinc-950">{img}</a>;
}

function LinkRow({ l }: { l: LinkEmbed }) {
    return (
        <a href={l.url} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-2 overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950 text-[12px] text-zinc-300 hover:border-zinc-700">
            {l.kind === 'youtube' && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.thumb} alt="" className="h-14 w-24 shrink-0 object-cover" loading="lazy" />
            )}
            <span className="min-w-0 truncate px-2 py-2">
                {l.kind === 'youtube' ? 'YouTube' : l.kind === 'vimeo' ? 'Vimeo' : l.host}
                <span className="ml-1 text-zinc-600">↗</span>
            </span>
        </a>
    );
}

const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

export function FeedLinkCard({ url, sensitive = false, fallback }: { url: string; sensitive?: boolean; fallback?: React.ReactNode }) {
    const [p, setP] = useState<LinkPreview | null>(null);
    const [shown, setShown] = useState(false);
    const [imgGone, setImgGone] = useState(false);
    const [textShown, setTextShown] = useState(false);
    const [thumb, setThumb] = useState(false);
    const prefs = useLanguagePrefs();
    useEffect(() => {
        let alive = true;
        void loadPreview(url).then((x) => { if (alive) setP(x); });
        return () => { alive = false; };
    }, [url]);
    if (!p || !p.ok) return <>{fallback ?? null}</>;
    const cardLang = worstLanguage(languageOf(p.title), languageOf(p.description));
    const view = languageView(cardLang, prefs);
    if (view === 'hide-final') return <>{fallback ?? null}</>;
    const blurText = view === 'blur' && !textShown;
    const href = p.final_url || url;
    const blur = !shown && (sensitive || matchesNsfw(p.title) || matchesNsfw(p.description));
    const tweet = tweetFields(p);
    if (tweet) return <TweetCard t={tweet} blurText={blurText} blurMedia={blur} onShowMedia={() => setShown(true)} />;
    const onImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        if (isSquareish(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)) setThumb(true);
    };
    if (thumb && p.image_url && !imgGone) {
        return (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={(e) => e.stopPropagation()}
                className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-2 hover:border-zinc-700">
                {blurText && <ShowAnyway onShow={() => setTextShown(true)} label={cardLang === 'slur' ? 'Offensive language' : 'Strong language'} />}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgGone(true)}
                    className={`h-16 w-16 shrink-0 rounded-xl bg-zinc-900 object-cover ${blur ? 'blur-md' : ''}`} />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] text-zinc-500">{p.site_name || hostOf(href)}</div>
                    {p.title && <div aria-hidden={blurText} className={`${blurText ? 'select-none blur-sm' : ''} mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug text-zinc-100`}>{p.title}</div>}
                    {p.description && <div aria-hidden={blurText} className={`${blurText ? 'select-none blur-sm' : ''} mt-0.5 line-clamp-2 text-[13px] leading-snug text-zinc-400`}>{p.description}</div>}
                </div>
            </a>
        );
    }
    return (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={(e) => e.stopPropagation()}
            className="block overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 hover:border-zinc-700">
            {p.image_url && !imgGone && (
                <div className="relative overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgGone(true)} onLoad={onImgLoad}
                        className={`aspect-[1.91/1] w-full bg-zinc-900 object-cover ${blur ? 'blur-2xl' : ''}`} />
                    {blur && (
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShown(true); }}
                            className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/60 text-[12px] text-zinc-200">
                            <span className="font-semibold">Sensitive image</span>
                            <span className="text-zinc-400">Tap to show</span>
                        </button>
                    )}
                </div>
            )}
            <div className="relative border-t border-zinc-900 px-3 py-2">
                {blurText && <ShowAnyway onShow={() => setTextShown(true)} label={cardLang === 'slur' ? 'Offensive language' : 'Strong language'} />}
                <div className="truncate text-[12px] text-zinc-500">{p.site_name || hostOf(href)}</div>
                {p.title && <div aria-hidden={blurText} className={`${blurText ? 'select-none blur-sm' : ''} mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug text-zinc-100`}>{p.title}</div>}
                {p.description && <div aria-hidden={blurText} className={`${blurText ? 'select-none blur-sm' : ''} mt-0.5 line-clamp-2 text-[13px] leading-snug text-zinc-400`}>{p.description}</div>}
            </div>
        </a>
    );
}

function ShowAnyway({ onShow, label = 'Strong language' }: { onShow: () => void; label?: string }) {
    return (
        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); onShow(); }}
            className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-lg bg-black/40 text-[12px] text-zinc-200">
            <span className="font-semibold">{label}</span>
            <span className="underline">Show anyway</span>
        </button>
    );
}

export function Links({ links, sensitive = false, cards = true }: { links: LinkEmbed[]; sensitive?: boolean; cards?: boolean }) {
    if (!links.length) return null;
    const card = cards ? firstCardUrl(links) : null;
    return (
        <div className="mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
            {links.map((l) => {
                const v = l.kind === 'link' ? null : parseVideoLink(l.url);
                if (v) return <VideoEmbed key={l.url} video={v} blurred={sensitive} />;
                return l.url === card
                    ? <FeedLinkCard key={l.url} url={l.url} sensitive={sensitive} fallback={<LinkRow l={l} />} />
                    : <LinkRow key={l.url} l={l} />;
            })}
        </div>
    );
}

export function SocialBadge({ post }: { post: FeedPost }) {
    const s = post.author.social;
    if (!s) return null;
    return (
        <span title={`${socialLabel(s)}: linked and verified`} aria-label={`Verified: ${socialLabel(s)}`}
            className="inline-flex shrink-0 items-center text-sky-400">
            <svg width={12} height={12} viewBox="0 0 24 24" aria-hidden className="shrink-0" fill="currentColor">
                <path d="M12 2l2.4 2.1 3.2-.4.9 3.1 2.8 1.6-1.2 3 1.2 3-2.8 1.6-.9 3.1-3.2-.4L12 22l-2.4-2.1-3.2.4-.9-3.1-2.8-1.6 1.2-3-1.2-3 2.8-1.6.9-3.1 3.2.4z" />
                <path d="M10.6 15.2l-3-3 1.1-1.1 1.9 1.9 4.6-4.6 1.1 1.1z" fill="#000" />
            </svg>
        </span>
    );
}

export interface PostCardProps {
    post: FeedPost;
    lock?: LockSummary;
    onOpen?: (p: FeedPost) => void;
    compact?: boolean;
    sensitive?: boolean;
    actions?: React.ReactNode;
    menu?: React.ReactNode;
    focused?: boolean;
    onPlayVideo?: (p: FeedPost) => void;
}

export default function PostCard(props: PostCardProps) {
    const { post } = props;
    const prefs = useLanguagePrefs();
    if (post.space) return <SpacePostCard post={post} space={post.space} />;
    const lang = post.language !== undefined ? post.language : languageOf(post.text);
    const view = languageView(lang, prefs);
    return <PostCardBody {...props} blurText={view !== 'show'} blurLabel={lang === 'slur' ? 'Offensive language' : 'Strong language'}
        externalVeil={post.source !== 'bchat' && !prefs.showExternalImages} />;
}

function WhyBlurred() {
    const [why, setWhy] = useState(false);
    return (
        <div className="relative mt-1 text-[12px] text-zinc-500" onClick={(e) => e.stopPropagation()}>
            <button data-feed-settings-toggle onClick={() => setWhy((w) => !w)} aria-expanded={why} className="underline hover:text-white">Why blurred? · Settings</button>
            {why && <FeedSettingsPanel onClose={() => setWhy(false)} />}
            {why && <p className="mt-1">This post contains language your feed settings blur. {FILTER_NOTE}</p>}
        </div>
    );
}

export function BlurredName({ children, className }: { children: React.ReactNode; className: string }) {
    const [shown, setShown] = useState(false);
    if (shown) return <span className={className}>{children}</span>;
    return (
        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShown(true); }} title="Name blurred: offensive language. Tap to show."
            className={`${className} select-none blur-sm`} aria-label="Name blurred: offensive language. Tap to show.">{children}</button>
    );
}

function PostCardBody({ post, lock, onOpen, compact = false, sensitive = false, actions, menu, focused = false, blurText = false, blurLabel, externalVeil = false, onPlayVideo }: PostCardProps & { blurText?: boolean; blurLabel?: string; externalVeil?: boolean }) {
    const [textShown, setTextShown] = useState(false);
    const nameBlurred = nameView(post.author.name) === 'blur';
    const veiled = blurText && !textShown;
    const link = sourceUrl(post) ?? (post.external ? externalPostUrl(post.txid) : null);
    const credit = post.credit ?? null;
    const handle = credit ? `@${credit.profileUrl.split('/').pop()}` : authorHandle(post);
    const profile = credit ? credit.profileUrl : authorHref(post.author);
    const out = credit ? { target: '_blank', rel: 'noopener noreferrer' } : {};
    const ringHandle = post.author.handle || (post.author.brand === 'b' ? officialAuthorFor(post.author)?.handle ?? null : null);
    const text = post.external ? stripTco(post.text) : post.text;
    const tributary = post.source === 'twetch' || post.source === 'treechat' || !!post.external;
    const focus = useFocusOpen();
    const onFocus = focus ? () => focus(post) : undefined;
    return (
        <article data-post-txid={post.txid} tabIndex={-1}
            onClick={onOpen ? () => onOpen(post) : undefined}
            className={`border-b border-zinc-900 px-4 py-3 ${onOpen ? 'cursor-pointer hover:bg-zinc-950/70' : ''}`}
        >
            {credit && (
                <div className="mb-1 flex items-center gap-1.5 pl-[30px] text-[12px] font-medium text-zinc-500">
                    <span aria-hidden>↻</span><span className="truncate">{credit.via} shared</span>
                </div>
            )}
            <div className="flex gap-3">
            <InSpaceRing handle={ringHandle} size={compact ? 32 : 40}>
                {profile
                    ? <a href={profile} {...out} onClick={(e) => e.stopPropagation()} className="shrink-0 self-start"><Avatar post={post} size={compact ? 32 : 40} /></a>
                    : <Avatar post={post} size={compact ? 32 : 40} />}
            </InSpaceRing>
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                    {nameBlurred
                        ? <BlurredName className="min-w-0 truncate text-[14px] font-semibold text-white">{post.author.name}</BlurredName>
                        : profile
                            ? <a href={profile} {...out} onClick={(e) => e.stopPropagation()} className="min-w-0 truncate text-[14px] font-semibold text-white hover:underline">{post.author.name}</a>
                            : <span className="min-w-0 truncate text-[14px] font-semibold text-white">{post.author.name}</span>}
                    {post.author.plus && badgeEligible(post) && <PlusBadge />}
                    {post.author.agent && <AgentBadge owner={post.author.agent.owner} bot={post.author.agent.bot} showOwner={!!post.author.agent.bot} />}
                    <SocialBadge post={post} />
                    {post.locked && paidPostsEnabled() && <PaidBadge cents={post.locked.priceCents} />}
                    {handle && (nameBlurred && post.source === 'treechat' && !post.author.handle
                        ? <BlurredName className="min-w-0 truncate text-[12px] text-zinc-500">{handle}</BlurredName>
                        : profile
                            ? <a href={profile} {...out} onClick={(e) => e.stopPropagation()} className="min-w-0 truncate text-[12px] text-zinc-500 hover:text-zinc-300">{handle}</a>
                            : <span className="min-w-0 truncate text-[12px] text-zinc-500">{handle}</span>)}
                    <span className="shrink-0 text-[12px] text-zinc-600">· {feedTimeLabel(post.at)}</span>
                    <AlsoOnTwetch txid={post.txid} />
                    <span className="ml-auto flex shrink-0 items-center gap-1 pl-1">
                        <SourceBadge post={post} />
                        {menu}
                    </span>
                </div>
                {text && (
                    <div className="relative">
                        {veiled && <ShowAnyway onShow={() => setTextShown(true)} label={blurLabel} />}
                        <p aria-hidden={veiled} className={`mt-1 whitespace-pre-wrap break-words leading-snug text-zinc-100 ${focused ? 'text-[17px]' : 'text-[15px]'} ${veiled ? 'select-none blur-sm' : ''}`}>
                            {text.length > 1200 && onOpen ? `${text.slice(0, 1200)}…` : text}
                        </p>
                    </div>
                )}
                {veiled && <WhyBlurred />}
                {post.locked && <PaidPostPanel post={post} />}
                {post.imported && (
                    <a href={post.imported.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                        className="mt-1 inline-block text-[12px] text-zinc-500 hover:underline">
                        Originally on X, {new Date(post.imported.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </a>
                )}
                {post.media.length > 0 && <MediaBlock media={post.media} sensitive={sensitive} external={externalVeil}
                    clip={post.external ? { title: post.text.split('\n')[0] || externalLabel(post.external), href: link, site: externalLabel(post.external) } : undefined}
                    onPlay={onPlayVideo ? () => onPlayVideo(post) : undefined} onFocus={onFocus} large={focused && !focus} />}
                <Links links={post.links} sensitive={sensitive || matchesNsfw(post.text)} cards={post.media.length === 0} />
                <div className="mt-2 flex items-center gap-4 text-[12px] text-zinc-500" onClick={(e) => e.stopPropagation()}>
                    {actions ?? (
                        <>
                            <span title="Replies">↩ {post.replies}</span>
                            <span title="Likes">♡ {post.likes}</span>
                        </>
                    )}
                    {lock && lock.total > 0 && (
                        <span title={`${lock.lockers} locker(s)`} className="text-amber-400">🔒 {formatLocked(lock.total)}</span>
                    )}
                    {credit && (
                        <a href={credit.originalUrl} target="_blank" rel="noopener noreferrer"
                            className="ml-auto text-zinc-500 hover:text-zinc-200">Original on X ↗</a>
                    )}
                    {link && tributary && (
                        <a href={link} target="_blank" rel="noopener noreferrer"
                            className={`${credit ? '' : 'ml-auto '}text-zinc-500 hover:text-zinc-200`}>
                            {post.external ? `Open on ${externalLabel(post.external)}` : `View on ${SOURCE_REGISTRY[post.source].label}`} ↗
                        </a>
                    )}
                    {onFocus && (
                        <button type="button" onClick={onFocus} aria-label="Focus post" title="Focus"
                            className={`${credit || (link && tributary) ? '' : 'ml-auto '}inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-900 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50`}>
                            <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                            </svg>
                        </button>
                    )}
                </div>
            </div>
            </div>
        </article>
    );
}
