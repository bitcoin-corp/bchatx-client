'use client';

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { postHref, type FeedPost } from '@/lib/feed/post';
import {
    clampPan, clampZoom, focusKey, neighbour, originalUrl, stepZoom, swipeCloses, toggleZoom, wheelZoom,
} from '@/lib/feed/focus-rules';

export const FocusContext = createContext<((p: FeedPost) => void) | null>(null);
export const useFocusOpen = () => useContext(FocusContext);

type Render = (p: FeedPost) => React.ReactNode;

export function useFocusModal(list: readonly FeedPost[], render: Render) {
    const [post, setPost] = useState<FeedPost | null>(null);
    const pushed = useRef(false);
    const returnTo = useRef<HTMLElement | null>(null);

    const open = useCallback((p: FeedPost) => {
        returnTo.current = (document.activeElement as HTMLElement | null) ?? null;
        setPost(p);
        const href = postHref(p);
        if (href.startsWith('/')) {
            try {
                window.history.pushState({ ...(window.history.state ?? {}), __focus: p.txid }, '', href);
                pushed.current = true;
            } catch { pushed.current = false; }
        }
    }, []);

    const finish = useCallback(() => {
        const txid = post?.txid;
        setPost(null);
        requestAnimationFrame(() => {
            const el = returnTo.current;
            if (el && el.isConnected) el.focus({ preventScroll: true });
            else if (txid) document.querySelector<HTMLElement>(`[data-post-txid="${txid}"]`)?.focus({ preventScroll: true });
        });
    }, [post]);

    const close = useCallback(() => {
        if (pushed.current) { pushed.current = false; window.history.back(); }
        finish();
    }, [finish]);

    useEffect(() => {
        if (!post) return;
        const onPop = () => { pushed.current = false; finish(); };
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, [post, finish]);

    const go = useCallback((dir: 1 | -1) => {
        if (!post) return;
        const n = neighbour(list.filter((p) => !p.space), post.txid, dir);
        if (!n) return;
        setPost(n);
        const href = postHref(n);
        if (pushed.current && href.startsWith('/')) {
            try { window.history.replaceState({ ...(window.history.state ?? {}), __focus: n.txid }, '', href); } catch {  }
        }
    }, [list, post]);

    const has = (dir: 1 | -1) => !!post && !!neighbour(list.filter((p) => !p.space), post.txid, dir);

    const modal = post ? (
        <FocusModal key={post.txid} post={post} onClose={close} onPrev={has(-1) ? () => go(-1) : undefined} onNext={has(1) ? () => go(1) : undefined}>
            <FocusContext.Provider value={null}>{render(post)}</FocusContext.Provider>
        </FocusModal>
    ) : null;
    return { open, modal };
}

const IconBtn = ({ label, onClick, disabled, children, className = '' }: {
    label: string; onClick?: () => void; disabled?: boolean; children: React.ReactNode; className?: string;
}) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
        className={`flex h-10 w-10 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-30 disabled:hover:bg-transparent ${className}`}>
        {children}
    </button>
);

const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export default function FocusModal({ post, onClose, onPrev, onNext, children }: {
    post: FeedPost; onClose: () => void; onPrev?: () => void; onNext?: () => void; children: React.ReactNode;
}) {
    const titleId = useId();
    const dialog = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [drag, setDrag] = useState(false);
    const [pull, setPull] = useState(0);
    const orig = originalUrl(post);

    const size = () => {
        const el = stage.current;
        return el ? { w: el.offsetWidth, h: el.offsetHeight } : { w: 0, h: 0 };
    };
    const applyZoom = useCallback((z: number) => {
        const nz = clampZoom(z);
        setZoom(nz);
        setPan((p) => { const s = size(); return clampPan(p.x, p.y, nz, s.w, s.h); });
    }, []);
    const reset = useCallback(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, []);

    useLayoutEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        if (!dialog.current?.contains(document.activeElement)) dialog.current?.focus({ preventScroll: true });
        return () => { document.body.style.overflow = prev; };
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement | null;
            const inField = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
            if (e.key === 'Tab' && dialog.current) {
                const f = Array.from(dialog.current.querySelectorAll<HTMLElement>(
                    'a[href], button:not([disabled]), input:not([disabled]), textarea, select, video[controls], [tabindex]:not([tabindex="-1"])',
                )).filter((el) => el.offsetParent !== null || el === document.activeElement);
                if (!f.length) { e.preventDefault(); return; }
                const first = f[0], last = f[f.length - 1];
                const active = document.activeElement;
                if (e.shiftKey && (active === first || active === dialog.current)) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && (active === last || !dialog.current.contains(active))) { e.preventDefault(); first.focus(); }
                return;
            }
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const k = focusKey(e.key, inField);
            if (!k) return;
            e.preventDefault();
            if (k === 'close') onClose();
            else if (k === 'prev') onPrev?.();
            else if (k === 'next') onNext?.();
            else if (k === 'zoom-in') applyZoom(stepZoom(zoom, 1));
            else if (k === 'zoom-out') applyZoom(stepZoom(zoom, -1));
            else reset();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose, onPrev, onNext, zoom, applyZoom, reset]);

    useEffect(() => {
        const el = stage.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            if (!(e.ctrlKey || e.metaKey) && zoom <= 1) return;
            e.preventDefault();
            applyZoom(wheelZoom(zoom, e.deltaY));
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [zoom, applyZoom]);

    const pts = useRef(new Map<number, { x: number; y: number }>());
    const gesture = useRef<{ startDist: number; startZoom: number; panFrom: { x: number; y: number }; at: { x: number; y: number }; moved: boolean } | null>(null);
    const onPointerDown = (e: React.PointerEvent) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const list = [...pts.current.values()];
        const dist = list.length >= 2 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0;
        gesture.current = { startDist: dist, startZoom: zoom, panFrom: pan, at: { x: e.clientX, y: e.clientY }, moved: false };
    };
    const onPointerMove = (e: React.PointerEvent) => {
        if (!pts.current.has(e.pointerId) || !gesture.current) return;
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = gesture.current;
        const list = [...pts.current.values()];
        if (list.length >= 2) {
            const d = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
            if (!g.startDist) { g.startDist = d; g.startZoom = zoom; return; }
            g.moved = true;
            applyZoom(g.startZoom * (d / g.startDist));
            return;
        }
        if (zoom <= 1) return;
        const dx = e.clientX - g.at.x, dy = e.clientY - g.at.y;
        if (!g.moved && Math.hypot(dx, dy) < 4) return;
        if (!g.moved) { g.moved = true; setDrag(true); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }
        const s = size();
        setPan(clampPan(g.panFrom.x + dx, g.panFrom.y + dy, zoom, s.w, s.h));
    };
    const onPointerUp = (e: React.PointerEvent) => {
        pts.current.delete(e.pointerId);
        if (pts.current.size === 0) { setDrag(false); }
        else if (gesture.current) {
            const rest = [...pts.current.values()][0];
            gesture.current = { startDist: 0, startZoom: zoom, panFrom: pan, at: rest, moved: true };
        }
    };
    const onClickCapture = (e: React.MouseEvent) => {
        if (gesture.current?.moved) { e.preventDefault(); e.stopPropagation(); gesture.current = null; }
    };

    const swipe = useRef<{ y: number; t: number } | null>(null);
    const onTouchStart = (e: React.TouchEvent) => {
        if (e.touches.length !== 1 || zoom > 1 || (scroller.current?.scrollTop ?? 0) > 0) { swipe.current = null; return; }
        swipe.current = { y: e.touches[0].clientY, t: Date.now() };
    };
    const onTouchMove = (e: React.TouchEvent) => {
        if (!swipe.current || e.touches.length !== 1) { swipe.current = null; setPull(0); return; }
        setPull(Math.max(0, e.touches[0].clientY - swipe.current.y));
    };
    const onTouchEnd = () => {
        const s = swipe.current;
        swipe.current = null;
        if (s && swipeCloses(pull, Date.now() - s.t)) onClose();
        setPull(0);
    };

    if (typeof document === 'undefined') return null;
    const pct = Math.round(zoom * 100);
    return createPortal(
        <div className="fixed inset-0 z-[100]" data-focus-modal>
            <div aria-hidden onClick={onClose}
                className="absolute inset-0 bg-black/75 backdrop-blur-md motion-safe:animate-[focusFade_160ms_ease-out]"
                style={{ opacity: pull ? Math.max(0.3, 1 - pull / 400) : undefined }} />
            <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
                className="pointer-events-none absolute inset-0 flex flex-col outline-none">
                <h2 id={titleId} className="sr-only">Post by {post.author.name}{post.text ? `: ${post.text.slice(0, 80)}` : ''}</h2>

                <div className="pointer-events-none relative z-10 flex items-center justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5">
                    <a href={orig.href} target="_blank" rel="noopener noreferrer"
                        className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/80 px-4 py-2 text-[13px] font-semibold text-white shadow-lg shadow-black/40 backdrop-blur transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
                        {orig.label}
                        <svg {...svg} width={14} height={14}><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
                    </a>
                    <button type="button" onClick={onClose} aria-label="Close"
                        className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-zinc-900/80 text-white shadow-lg shadow-black/40 backdrop-blur transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
                        <svg {...svg} width={20} height={20}><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                </div>

                {onPrev && (
                    <button type="button" onClick={onPrev} aria-label="Previous post"
                        className="pointer-events-auto absolute left-4 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-zinc-900/70 text-white backdrop-blur transition hover:bg-zinc-800 md:flex">
                        <svg {...svg}><path d="M15 6l-6 6 6 6" /></svg>
                    </button>
                )}
                {onNext && (
                    <button type="button" onClick={onNext} aria-label="Next post"
                        className="pointer-events-auto absolute right-4 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-zinc-900/70 text-white backdrop-blur transition hover:bg-zinc-800 md:flex">
                        <svg {...svg}><path d="M9 6l6 6-6 6" /></svg>
                    </button>
                )}

                <div ref={scroller} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
                    onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
                    className="pointer-events-auto absolute inset-0 overflow-y-auto overscroll-contain bg-black pb-28 pt-16 sm:bg-transparent sm:pt-20">
                    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
                        className="flex min-h-full items-start justify-center sm:items-center sm:px-6"
                        style={{ transform: pull ? `translateY(${pull}px)` : undefined }}>
                        <div ref={stage}
                            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
                            onClickCapture={onClickCapture}
                            onDoubleClick={(e) => {
                                if ((e.target as HTMLElement).closest('button, a, input, textarea, video, audio')) return;
                                const nz = toggleZoom(zoom);
                                if (nz === 1) reset(); else applyZoom(nz);
                            }}
                            className={`w-full max-w-[640px] origin-center select-auto motion-safe:animate-[focusIn_200ms_cubic-bezier(.2,.8,.2,1)] ${drag ? 'cursor-grabbing' : zoom > 1 ? 'cursor-grab' : ''} ${pull ? '' : 'motion-safe:transition-transform motion-safe:duration-150'}`}
                            style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`, touchAction: zoom > 1 ? 'none' : 'pan-y' }}>
                            <div className="overflow-hidden border-zinc-800 bg-black shadow-2xl shadow-black/60 sm:rounded-3xl sm:border [&>article]:border-b-0 [&>article]:px-5 [&>article]:py-4 [&>article:hover]:bg-transparent">
                                {children}
                            </div>
                        </div>
                    </div>
                </div>

                <div role="toolbar" aria-label="Zoom"
                    className="pointer-events-auto absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/10 bg-zinc-900/85 p-1 shadow-xl shadow-black/50 backdrop-blur-xl">
                    {onPrev && <IconBtn label="Previous post" onClick={onPrev} className="md:hidden"><svg {...svg}><path d="M15 6l-6 6 6 6" /></svg></IconBtn>}
                    <IconBtn label="Zoom out" onClick={() => applyZoom(stepZoom(zoom, -1))} disabled={zoom <= 0.5}><svg {...svg}><path d="M5 12h14" /></svg></IconBtn>
                    <span aria-live="polite" className="w-14 text-center text-[13px] font-semibold tabular-nums text-white">{pct}%</span>
                    <IconBtn label="Zoom in" onClick={() => applyZoom(stepZoom(zoom, 1))} disabled={zoom >= 4}><svg {...svg}><path d="M12 5v14M5 12h14" /></svg></IconBtn>
                    <IconBtn label="Reset zoom" onClick={reset} disabled={zoom === 1 && pan.x === 0 && pan.y === 0}><svg {...svg}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 5v6h-6" /></svg></IconBtn>
                    <IconBtn label="Close" onClick={onClose}><svg {...svg}><path d="M6 6l12 12M18 6L6 18" /></svg></IconBtn>
                    {onNext && <IconBtn label="Next post" onClick={onNext} className="md:hidden"><svg {...svg}><path d="M9 6l6 6-6 6" /></svg></IconBtn>}
                </div>
            </div>
        </div>,
        document.body,
    );
}
