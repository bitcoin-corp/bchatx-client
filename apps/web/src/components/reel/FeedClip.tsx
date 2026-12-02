'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import type { FeedMedia } from '@/lib/feed/media';
import {
    canHover, clearHovered, currentHovered, setHovered, currentWinner, forgetCandidate, prefersReducedMotion, reportVisibility, setSoundPreferred,
    soundPreferred, subscribeAutoplay,
} from '@/lib/feed/autoplay';

function subscribeHoverQuery(cb: () => void) {
    const mq = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    mq?.addEventListener?.('change', cb);
    return () => mq?.removeEventListener?.('change', cb);
}

const THRESHOLDS = [0, 0.25, 0.5, 0.6, 0.75, 0.9, 1];

export default function FeedClip({ m, title, onPlay }: { m: FeedMedia; title: string; onPlay: () => void }) {
    const id = useId();
    const box = useRef<HTMLDivElement>(null);
    const v = useRef<HTMLVideoElement>(null);
    const [near, setNear] = useState(false);
    const [ready, setReady] = useState(false);
    const [posterOk, setPosterOk] = useState(true);
    const [failed, setFailed] = useState(false);
    const [forcedMute, setForcedMute] = useState(false);
    const [reduced] = useState(prefersReducedMotion);
    const hoverMode = useSyncExternalStore(subscribeHoverQuery, canHover, () => false);
    const winner = useSyncExternalStore(subscribeAutoplay, currentWinner, () => null);
    const hovered = useSyncExternalStore(subscribeAutoplay, currentHovered, () => null);
    const sound = useSyncExternalStore(subscribeAutoplay, soundPreferred, () => false);
    const playing = !reduced && near && !failed && (hoverMode ? hovered === id : winner === id);

    useEffect(() => () => clearHovered(id), [id]);

    const onEnter = (e: PointerEvent) => {
        if (reduced || e.pointerType === 'touch' || !hoverMode) return;
        setHovered(id);
        const el = v.current;
        if (el) {
            el.muted = !sound;
            void el.play().catch(() => { el.muted = true; void el.play().catch(() => {}); });
        }
    };
    const onLeave = (e: PointerEvent) => {
        if (e.pointerType === 'touch' || !hoverMode) return;
        clearHovered(id);
        const el = v.current;
        if (el) { el.pause(); el.currentTime = 0; }
    };
    const poster = m.poster ?? m.thumb ?? null;

    useEffect(() => {
        const el = box.current;
        if (!el) return;
        const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '100% 0px' });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    useEffect(() => {
        const el = box.current;
        if (!el || reduced || hoverMode) return;
        const io = new IntersectionObserver(([e]) => {
            const r = e.boundingClientRect;
            reportVisibility({ id, ratio: e.isIntersecting ? e.intersectionRatio : 0, centreDistance: Math.abs(r.top + r.height / 2 - window.innerHeight / 2) });
        }, { threshold: THRESHOLDS });
        io.observe(el);
        return () => { io.disconnect(); forgetCandidate(id); };
    }, [id, reduced, hoverMode]);

    useEffect(() => {
        const el = v.current;
        if (!el) return;
        if (!playing) { el.pause(); if (hoverMode) el.currentTime = 0; return; }
        el.muted = !sound;
        el.play().catch((e: unknown) => {
            if (e instanceof DOMException && e.name === 'NotAllowedError' && !el.muted) {
                el.muted = true;
                setForcedMute(true);
                void el.play().catch(() => {});
            }
        });
    }, [playing, sound, near, hoverMode]);

    const muted = !sound || forcedMute;
    return (
        <div ref={box} onPointerEnter={onEnter} onPointerLeave={onLeave} className="relative block aspect-video w-full overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950">
            {poster && posterOk ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={poster} alt="" loading="lazy" decoding="async" onError={() => setPosterOk(false)}
                    className={`absolute inset-0 h-full w-full object-cover transition-opacity ${ready && playing ? 'opacity-0' : ''}`} />
            ) : (
                <span className={`absolute inset-0 flex flex-col justify-end bg-gradient-to-br from-zinc-800 via-zinc-900 to-black p-4 ${ready ? 'invisible' : ''}`}>
                    <span className="line-clamp-3 text-[17px] font-semibold leading-snug text-white">{title}</span>
                </span>
            )}
            {near && !failed && (
                <video ref={v} src={m.src} poster={poster ?? undefined} muted playsInline loop
                    preload={playing || hoverMode || !poster || !posterOk ? 'auto' : 'metadata'} onLoadedData={() => setReady(true)} onError={() => setFailed(true)}
                    className={`absolute inset-0 h-full w-full object-cover ${ready && (playing || !poster || !posterOk) ? '' : 'opacity-0'}`} />
            )}
            <button type="button" onClick={onPlay} aria-label={title ? `Watch: ${title}` : 'Watch video'} className="absolute inset-0" />
            {playing && (
                <button type="button" onClick={() => { setForcedMute(false); setSoundPreferred(muted); }}
                    aria-label={muted ? 'Turn sound on' : 'Mute'} aria-pressed={!muted}
                    className="absolute bottom-2 right-2 flex h-8 items-center gap-1 rounded-full bg-black/70 px-2.5 text-[13px] text-white ring-1 ring-white/20">
                    <span aria-hidden>{muted ? '🔇' : '🔊'}</span>{forcedMute && <span>Tap for sound</span>}
                </button>
            )}
        </div>
    );
}
