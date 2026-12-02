'use client';

import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Mic } from 'lucide-react';
import { ALWAYS_IN_SPACE, RING_GRADIENT, inSpaceHref, inSpaceTicker, ringGeometry, type OnStageMap } from '@/lib/in-space-rules';

const ENDPOINT = '/api/bitsign/spaces/on-stage';
const POLL_MS = 30_000;

let map: OnStageMap = { ...ALWAYS_IN_SPACE };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let users = 0;

async function refresh() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
        const r = await fetch(ENDPOINT, { credentials: 'omit' });
        if (!r.ok) return;
        const d = (await r.json()) as { on_stage?: OnStageMap };
        if (d.on_stage && typeof d.on_stage === 'object') {
            map = { ...ALWAYS_IN_SPACE, ...d.on_stage };
            listeners.forEach((l) => l());
        }
    } catch {  }
}

function subscribe(l: () => void) {
    listeners.add(l);
    return () => { listeners.delete(l); };
}

export function useOnStage(): OnStageMap {
    useEffect(() => {
        users++;
        if (!timer) { void refresh(); timer = setInterval(refresh, POLL_MS); }
        return () => {
            users--;
            if (users <= 0 && timer) { clearInterval(timer); timer = null; }
        };
    }, []);
    return useSyncExternalStore(subscribe, () => map, () => map);
}

export function useInSpace(handle: string | null | undefined): string | null {
    return inSpaceTicker(useOnStage(), handle);
}

function go(e: React.MouseEvent | React.KeyboardEvent, href: string) {
    e.preventDefault();
    e.stopPropagation();
    window.location.assign(href);
}

export default function InSpaceRing({ handle, size, children, linkAvatar = false }: {
    handle: string | null | undefined;
    size: number;
    children: ReactNode;
    linkAvatar?: boolean;
}) {
    const ticker = useInSpace(handle);
    if (!ticker) return <>{children}</>;
    const href = inSpaceHref(ticker);
    const { ring, gap, badge } = ringGeometry(size);
    const label = `In the $${ticker} Space — open it`;
    const outer = size + 2 * (ring + gap);
    return (
        <span data-in-space={ticker} className="relative inline-flex shrink-0" style={{ width: outer, height: outer, margin: -(ring + gap) }}>
            <span aria-hidden className="in-space-ring absolute inset-0 rounded-full" style={{ background: RING_GRADIENT }} />
            <span aria-hidden className="absolute rounded-full" style={{ inset: ring, background: 'var(--brand-bg, #000)' }} />
            {linkAvatar ? (
                <a href={href} aria-label={label} title={label} onClick={(e) => go(e, href)} className="relative rounded-full" style={{ margin: ring + gap }}>
                    {children}
                </a>
            ) : (
                <span className="relative" style={{ margin: ring + gap }}>{children}</span>
            )}
            <span role="link" tabIndex={0} aria-label={label} title={label}
                onClick={(e) => go(e, href)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') go(e, href); }}
                className="absolute bottom-0 right-0 flex cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2"
                style={{ width: badge, height: badge, background: RING_GRADIENT, border: `${gap + 1}px solid var(--brand-bg, #000)`, color: '#111' }}>
                <Mic size={Math.max(8, Math.round(badge * 0.55))} strokeWidth={2.5} aria-hidden />
            </span>
        </span>
    );
}
