'use client';

import ErrorNotice from '@/components/ErrorNotice';
import { safeName } from '@/lib/feed/language';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PLUS_POST_CHARS, showPlusUpsell } from '@/lib/bchatx-plus-perks';
import { FeedLinkCard } from '@/components/feed/PostCard';
import { firstCardUrl } from '@/lib/feed/link-card';
import VideoEmbed from '@/components/VideoEmbed';
import { firstVideoLink } from '@/lib/video-embed';
import { matchesNsfw } from '@/lib/feed/nsfw';
import { mediaFromText, type FeedMedia } from '@/lib/feed/media';
import type { FeedPost } from '@/lib/feed/post';
import { FEED_WALLET_LABELS } from '@/lib/feed/publish-client';
import { useFeedPublisher } from '@/components/feed/useFeedPublisher';
import {
    fmtUsdCents, MAX_TEASER_CHARS, newPostKey, PAID_DEFAULT_CENTS, paidPostsEnabled, parseUsdToCents, sealLocked, toB64, validatePriceCents,
} from '@/lib/feed/paid-post';
import { blurredPreview, escrowPostKey } from '@/lib/feed/paid-post-client';
import { buildPostScript, estimatePostFee, MAX_INLINE_IMAGE_BYTES, MAX_INLINE_VIDEO_BYTES, MAX_POSTER_BYTES, MAX_POST_CHARS, MAX_POST_IMAGES, POST_VIDEO_MIMES, validatePost, type PostImage } from '@/lib/feed/script';
import { FEED_APP } from '@/lib/feed/sources';
import { crosspostToTwetch, twetchCrosspostEnabled } from '@/lib/feed/twetch-crosspost';
import { twetchWallet, twetchLinkStatus } from '@/lib/feed/twetch-wallet';

async function toPostImage(file: File): Promise<PostImage> {
    const raw = new Uint8Array(await file.arrayBuffer());
    if (file.type === 'image/gif') {
        if (raw.length > MAX_INLINE_IMAGE_BYTES) throw new Error('That GIF is too large to post.');
        return { bytes: Array.from(raw), mime: 'image/gif', filename: file.name.slice(0, 64) || 'image.gif' };
    }
    const bmp = await createImageBitmap(file);
    let max = 1600;
    for (let attempt = 0; attempt < 6; attempt++) {
        const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bmp.width * scale));
        canvas.height = Math.max(1, Math.round(bmp.height * scale));
        canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        for (const q of [0.82, 0.7, 0.58]) {
            const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
            if (blob && blob.size <= MAX_INLINE_IMAGE_BYTES) {
                return { bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), mime: 'image/jpeg', filename: 'image.jpg' };
            }
        }
        max = Math.round(max * 0.7);
    }
    throw new Error('That image is too large to post, even after shrinking.');
}

type PostVideo = { video: PostImage; poster: PostImage | null; url: string; posterUrl: string | null; seconds: number };

const SHOWN_SATS_PER_KB = 100;
export const VIDEO_ACCEPT = POST_VIDEO_MIMES.join(',');
export const formatMB = (bytes: number) => `${(bytes / 1_000_000).toFixed(bytes < 100_000 ? 2 : 1)} MB`;

async function toPostVideo(file: File): Promise<PostVideo> {
    const mime = (file.type || '').toLowerCase();
    if (!(POST_VIDEO_MIMES as readonly string[]).includes(mime)) throw new Error('Videos must be MP4, WebM or MOV.');
    if (file.size > MAX_INLINE_VIDEO_BYTES) {
        throw new Error(`That video is ${formatMB(file.size)}. Posts take videos up to ${formatMB(MAX_INLINE_VIDEO_BYTES)}. For longer ones, share a YouTube link, or upload it in a room (25 MB). Posting it on X? Turn on Sync from X on your profile and it comes over by itself.`);
    }
    const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
    const url = URL.createObjectURL(file);
    let poster: PostImage | null = null;
    let posterUrl: string | null = null;
    let seconds = 0;
    try {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.src = url;
        await new Promise<void>((ok, bad) => { v.onloadeddata = () => ok(); v.onerror = () => bad(new Error('unreadable')); setTimeout(() => bad(new Error('timeout')), 8000); });
        seconds = Number.isFinite(v.duration) ? v.duration : 0;
        v.currentTime = Math.min(0.5, seconds / 2 || 0);
        await new Promise<void>((ok) => { v.onseeked = () => ok(); setTimeout(ok, 1500); });
        let max = 640;
        for (let i = 0; i < 4 && !poster; i++, max = Math.round(max * 0.7)) {
            const scale = Math.min(1, max / Math.max(v.videoWidth || 1, v.videoHeight || 1));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round((v.videoWidth || 320) * scale));
            c.height = Math.max(1, Math.round((v.videoHeight || 180) * scale));
            c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
            const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.6));
            if (blob && blob.size <= MAX_POSTER_BYTES) {
                poster = { bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), mime: 'image/jpeg', filename: 'poster.jpg' };
                posterUrl = URL.createObjectURL(blob);
            }
        }
    } catch {  }
    return { video: { bytes, mime, filename: mime === 'video/webm' ? 'video.webm' : mime === 'video/quicktime' ? 'video.mov' : 'video.mp4' }, poster, url, posterUrl, seconds };
}

export interface ComposerProps {
    handle: string;
    replyTo?: FeedPost | null;
    placeholder?: string;
    beforePost?: () => Promise<boolean>;
    onPosted?: (p: FeedPost) => void;
    autoFocus?: boolean;
    initialText?: string;
}

const nowMs = () => Date.now();

export default function FeedComposer({ handle, replyTo = null, placeholder, beforePost, onPosted, autoFocus, initialText = '' }: ComposerProps) {
    const [text, setText] = useState(initialText);
    const [images, setImages] = useState<{ img: PostImage; url: string }[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const fileRef = useRef<HTMLInputElement | null>(null);
    const videoRef = useRef<HTMLInputElement | null>(null);
    const [video, setVideo] = useState<PostVideo | null>(null);
    const [readingVideo, setReadingVideo] = useState(false);
    const canLock = paidPostsEnabled() && !replyTo;
    const [locked, setLocked] = useState(false);
    const [teaser, setTeaser] = useState('');
    const [priceText, setPriceText] = useState((PAID_DEFAULT_CENTS / 100).toFixed(2));
    const [previewBlur, setPreviewBlur] = useState(true);
    const priceCents = parseUsdToCents(priceText);
    const { publish, walletModal, currentWallet, changeWallet } = useFeedPublisher(handle);
    const replyingToTwetch = replyTo?.source === 'twetch';
    const [twetchLinked, setTwetchLinked] = useState(false);
    const [twetchChecked, setTwetchChecked] = useState(false);
    const [alsoTwetch, setAlsoTwetch] = useState(false);
    const [twetchDone, setTwetchDone] = useState<string | null>(null);
    const [twetchRetry, setTwetchRetry] = useState<{ txid: string; text: string; reply?: string; error: string } | null>(null);
    useEffect(() => {
        if (!twetchCrosspostEnabled()) return;
        let live = true;
        void (async () => {
            const s = await twetchLinkStatus();
            if (!live) return;
            setTwetchChecked(true);
            if (s.linked) { setTwetchLinked(true); if (replyingToTwetch) setAlsoTwetch(true); }
        })();
        return () => { live = false; };
    }, [replyingToTwetch]);
    const sendToTwetch = async (txid: string, body: string, reply?: string) => {
        setTwetchRetry(null);
        const r = await crosspostToTwetch(txid, body, { wallet: twetchWallet() }, reply);
        if (r.ok) setTwetchDone(r.url);
        else setTwetchRetry({ txid, text: body, reply, error: r.error });
    };
    const [plus, setPlus] = useState(false);
    const [maxChars, setMaxChars] = useState(MAX_POST_CHARS);
    useEffect(() => {
        let live = true;
        fetch('/api/feed/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))
            .then((b: { plus?: boolean; postChars?: number } | null) => {
                if (!live || !b) return;
                setPlus(!!b.plus);
                if (typeof b.postChars === 'number' && b.postChars >= MAX_POST_CHARS) setMaxChars(b.postChars);
            }).catch(() => {});
        return () => { live = false; };
    }, [handle]);

    const link = useMemo(() => firstCardUrl(text), [text]);
    const videoLink = useMemo(() => firstVideoLink(mediaFromText(text).links.filter((l) => l.kind !== 'link').map((l) => l.url)), [text]);
    const input = useMemo(() => ({
        text,
        media: [...(video ? [video.video, ...(video.poster ? [video.poster] : [])] : []), ...images.map((i) => i.img)],
        replyTo: replyTo?.txid ?? null,
        threadId: replyTo?.source === 'treechat' ? replyTo.threadId : null,
    }), [text, images, video, replyTo]);
    const videoFee = useMemo(() => {
        if (!video) return 0;
        const bytes = video.video.bytes.length + (video.poster?.bytes.length ?? 0) + text.length + 200;
        return estimatePostFee(bytes, SHOWN_SATS_PER_KB);
    }, [video, text]);

    const addVideo = async (file: File | null | undefined) => {
        if (!file) return;
        setError('');
        setReadingVideo(true);
        try {
            setVideo(await toPostVideo(file));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not read that video.');
        } finally {
            setReadingVideo(false);
        }
    };
    const lockInvalid = locked
        ? (priceCents == null ? 'Enter a price in dollars, like 0.20.' : validatePriceCents(priceCents))
            ?? (!teaser.trim() ? 'Write a free teaser line for readers.' : teaser.trim().length > MAX_TEASER_CHARS ? `Keep the teaser under ${MAX_TEASER_CHARS} characters.` : null)
        : null;
    const invalid = validatePost(input, maxChars) ?? lockInvalid;
    const left = maxChars - text.trim().length;
    const upsell = showPlusUpsell(text.trim().length, plus);

    const addFiles = async (files: FileList | null) => {
        if (!files) return;
        setError('');
        const room = MAX_POST_IMAGES - images.length;
        const picked = Array.from(files).filter((f) => /^image\/(jpeg|png|gif|webp)$/i.test(f.type)).slice(0, room);
        try {
            const next = await Promise.all(picked.map(async (f) => ({ img: await toPostImage(f), url: URL.createObjectURL(f) })));
            setImages((prev) => [...prev, ...next]);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not read that image.');
        }
    };

    const post = async () => {
        if (busy || invalid) return;
        setBusy(true);
        setError('');
        setNote('');
        setTwetchDone(null);
        setTwetchRetry(null);
        try {
            if (beforePost && !(await beforePost())) return;
            let paid: { key: string; script: () => ReturnType<typeof buildPostScript> } | null = null;
            if (locked && priceCents != null) {
                const key = newPostKey();
                const envelope = await sealLocked({
                    v: 1, text: text.trim(),
                    media: (input.media ?? []).map((m) => ({ mime: m.mime, b64: toB64(m.bytes), ...(m.filename ? { filename: m.filename } : {}) })),
                }, key);
                const preview = previewBlur && images[0] ? await blurredPreview(images[0].url) : null;
                const lockedInput = { text: teaser.trim(), media: preview ? [preview] : [], replyTo: null, locked: { priceCents, envelope } };
                paid = { key, script: () => buildPostScript(lockedInput, maxChars) };
            }
            const done = await publish(paid ? paid.script : () => buildPostScript(input, maxChars), paid ? 'bChatX paid post' : replyTo ? 'bChat reply' : 'bChat post');
            if (!done) return;
            const { txid, ingested } = done;
            if (paid && priceCents != null) {
                const esc = await escrowPostKey(txid, paid.key);
                const shown: FeedPost = {
                    txid, text: teaser.trim(), images: [], media: [], links: [], app: FEED_APP, source: 'bchat', threadId: null, replyTo: null,
                    author: { address: '', bapId: null, name: handle, avatar: null, handle }, at: nowMs(), likes: 0, replies: 0,
                    locked: { priceCents },
                };
                onPosted?.(shown);
                setText(''); setImages([]); setVideo(null); setTeaser(''); setLocked(false);
                if (esc.ok) setNote(`Posted. Locked at ${fmtUsdCents(priceCents)}; readers pay you directly to unlock.`);
                else setError(`Posted, but the key is not with bChatX yet (${esc.error}). It is kept in this browser; open the post to retry.`);
                return;
            }
            const media: FeedMedia[] = [
                ...(video ? [{ kind: 'video' as const, src: video.url, mime: video.video.mime, thumb: null, ref: `${txid}_0`, poster: video.posterUrl }] : []),
                ...images.map((i) => ({ kind: 'image' as const, src: i.url, mime: i.img.mime, thumb: null, ref: `${txid}_0` })),
            ];
            const shown: FeedPost = {
                txid, text: text.trim(), images: media.map((m) => ({ src: m.src, mime: m.mime })), media, links: mediaFromText(text.trim()).links,
                app: FEED_APP, source: 'bchat', threadId: input.threadId ?? null, replyTo: replyTo?.txid ?? null,
                author: { address: '', bapId: null, name: handle, avatar: null, handle }, at: nowMs(), likes: 0, replies: 0,
            };
            onPosted?.(shown);
            if (ingested && onPosted) {
                void fetch(`/api/feed/post/${txid}`).then((r) => (r.ok ? r.json() : null))
                    .then((b: { post?: FeedPost } | null) => { if (b?.post?.author) onPosted({ ...shown, author: b.post.author }); })
                    .catch(() => {});
            }
            if (twetchLinked && alsoTwetch && twetchCrosspostEnabled()) void sendToTwetch(txid, text.trim(), replyTo?.txid);
            const hadVideo = !!video;
            setText('');
            setImages([]);
            setVideo(null);
            setNote(hadVideo
                ? 'Posted. The video plays here now; others see it once the network has it (usually under a minute).'
                : ingested ? 'Posted.' : 'Posted — it will appear in the feed within a few minutes.');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not post.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="border-b border-zinc-900 px-4 py-3">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={replyTo ? 2 : 3} autoFocus={autoFocus}
                maxLength={maxChars + 200}
                placeholder={placeholder ?? (replyTo ? `Reply to ${safeName(replyTo.author.name)}` : 'What’s happening?')}
                className="w-full resize-none bg-transparent text-[15px] text-white placeholder:text-zinc-600 focus:outline-none" />
            {canLock && locked && (
                <div className="mt-2 space-y-2 rounded-xl border border-[#F5C542]/25 bg-[#F5C542]/[0.04] p-2.5">
                    <p className="text-[11px] text-zinc-400">The text and media above are encrypted before they go on chain. Readers see only the teaser{previewBlur ? ' and a blurred preview of your first image' : ''} until they pay.</p>
                    <input value={teaser} onChange={(e) => setTeaser(e.target.value)} maxLength={MAX_TEASER_CHARS + 20} placeholder="Free teaser everyone sees"
                        className="w-full rounded-lg border border-zinc-800 bg-black px-3 py-1.5 text-[14px] text-white placeholder:text-zinc-600 focus:border-[#F5C542] focus:outline-none" />
                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-zinc-400">
                        <label className="flex items-center gap-1">Price $
                            <input value={priceText} onChange={(e) => setPriceText(e.target.value)} inputMode="decimal" aria-label="Price in US dollars"
                                className="w-20 rounded-lg border border-zinc-800 bg-black px-2 py-1 text-[14px] text-white focus:border-[#F5C542] focus:outline-none" />
                        </label>
                        <span>1¢ to $100, paid in BSV at the current rate</span>
                        {images.length > 0 && (
                            <label className="flex items-center gap-1"><input type="checkbox" checked={previewBlur} onChange={(e) => setPreviewBlur(e.target.checked)} /> Blurred preview</label>
                        )}
                    </div>
                </div>
            )}
            {images.length > 0 && (
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {images.map((i, n) => (
                        <div key={i.url} className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={i.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
                            <button onClick={() => setImages((prev) => prev.filter((_, k) => k !== n))} aria-label="Remove image"
                                className="absolute right-1 top-1 rounded-full bg-black/70 px-1.5 text-[11px] text-white">✕</button>
                        </div>
                    ))}
                </div>
            )}
            {video && (
                <div className="mt-2 overflow-hidden rounded-xl border border-zinc-800 bg-black">
                    <div className="relative">
                        <video src={video.url} poster={video.posterUrl ?? undefined} controls muted playsInline preload="metadata" className="block max-h-72 w-full bg-black" />
                        <button onClick={() => setVideo(null)} disabled={busy} aria-label="Remove video"
                            className="absolute right-1.5 top-1.5 rounded-full bg-black/70 px-2 text-[12px] text-white">✕</button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-zinc-900 px-3 py-1.5 text-[11px] text-zinc-400">
                        <span>{formatMB(video.video.bytes.length)} of {formatMB(MAX_INLINE_VIDEO_BYTES)}{video.seconds ? ` · ${Math.round(video.seconds)} s` : ''}</span>
                        <span>Stored on-chain · network fee ≈ {videoFee.toLocaleString('en-GB')} sats, paid from your wallet</span>
                    </div>
                </div>
            )}
            {readingVideo && <p className="mt-2 text-[12px] text-zinc-400">Reading video…</p>}
            {videoLink && <div className="mt-2"><VideoEmbed video={videoLink} /></div>}
            {link && <div className="mt-2"><FeedLinkCard url={link} sensitive={matchesNsfw(text)} /></div>}
            {upsell && (
                <p className="mt-2 text-[12px] text-zinc-400">
                    <a href="/plus" className="text-amber-300 hover:underline">Plus lets you write up to {PLUS_POST_CHARS.toLocaleString('en-GB')}</a>
                </p>
            )}
            {error && <ErrorNotice message={error} className="mt-2 text-[12px] text-red-400" />}
            {note && !error && <p className="mt-2 text-[12px] text-emerald-400">{note}</p>}
            {replyingToTwetch && twetchChecked && !twetchLinked && twetchCrosspostEnabled() && (
                <p className="mt-1 text-[11px] text-zinc-500">This reply stays on bChatX. Link Twetch in bWalletX (Settings › Twetch) to reply on Twetch.</p>
            )}
            {twetchDone && <p className="mt-1 text-[12px]"><a href={twetchDone} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">Posted to Twetch ↗</a></p>}
            {twetchRetry && (
                <p className="mt-1 text-[12px] text-red-400">{twetchRetry.error}{' '}
                    <button onClick={() => void sendToTwetch(twetchRetry.txid, twetchRetry.text, twetchRetry.reply)} className="underline">Retry</button>
                </p>
            )}
            <div className="mt-2 flex items-center gap-3">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple hidden
                    onChange={(e) => { void addFiles(e.target.files); e.target.value = ''; }} />
                <button onClick={() => fileRef.current?.click()} disabled={images.length >= MAX_POST_IMAGES || busy}
                    title="Add images" aria-label="Add images"
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white disabled:opacity-40">
                    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m21 16-5-5-9 9" />
                    </svg>
                </button>
                <input ref={videoRef} type="file" accept={VIDEO_ACCEPT} hidden
                    onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ''; }} />
                <button onClick={() => videoRef.current?.click()} disabled={!!video || readingVideo || busy}
                    title={`Add a video (up to ${formatMB(MAX_INLINE_VIDEO_BYTES)})`} aria-label="Add a video"
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white disabled:opacity-40">
                    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="5" width="14" height="14" rx="2" /><path d="m16 10 6-3v10l-6-3z" />
                    </svg>
                </button>
                {canLock && (
                    <button onClick={() => setLocked((v) => !v)} disabled={busy} aria-pressed={locked}
                        title="Lock this post: readers pay you to see it"
                        className={`rounded-full px-2 py-1 text-[11px] font-semibold ${locked ? 'bg-[#F5C542] text-black' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'}`}>
                        {locked ? `Locked · ${priceCents != null && !validatePriceCents(priceCents) ? fmtUsdCents(priceCents) : '?'}` : 'Lock this post'}
                    </button>
                )}
                {twetchLinked && !locked && (
                    <label className="flex items-center gap-1 text-[11px] text-zinc-400" title="Also posts this text to Twetch, with a short 'via bchatx.com' line">
                        <input type="checkbox" checked={alsoTwetch} onChange={(e) => setAlsoTwetch(e.target.checked)} disabled={busy} /> {replyingToTwetch ? 'Also reply on Twetch' : 'Also post to Twetch'}
                    </label>
                )}
                {currentWallet && (
                    <button onClick={changeWallet} disabled={busy} title="Choose a different wallet next time"
                        className="truncate text-[11px] text-zinc-600 hover:text-zinc-300">
                        {FEED_WALLET_LABELS[currentWallet]} · change
                    </button>
                )}
                <span className={`ml-auto text-[11px] ${left < 0 ? 'text-red-400' : left < 100 ? 'text-amber-400' : 'text-zinc-600'}`}>{left}</span>
                <button onClick={() => void post()} disabled={busy || !!invalid}
                    className="rounded-full bg-white px-4 py-1.5 text-[13px] font-semibold text-black disabled:opacity-40">
                    {busy ? (video ? 'Posting video…' : 'Posting…') : replyTo ? 'Reply' : 'Post'}
                </button>
            </div>
            {walletModal}
        </div>
    );
}
