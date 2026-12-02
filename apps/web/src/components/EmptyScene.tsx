import type { ReactNode } from 'react';
import { bavatarSrc } from '@/lib/bavatar/url';

const SHADE = 'linear-gradient(180deg, rgb(0 0 0 / .15) 0%, rgb(0 0 0 / .25) 45%, rgb(0 0 0 / .7) 100%), linear-gradient(90deg, rgb(0 0 0 / .45) 0%, rgb(0 0 0 / 0) 60%)';

function ArtImg({ seed, eager }: { seed: string; eager?: boolean }) {
    const src = bavatarSrc(seed) ?? bavatarSrc('bchatx');
    return (
        <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src ?? ''} alt="" aria-hidden="true" width={1200} height={1200}
                loading={eager ? 'eager' : 'lazy'} decoding="async"
                className="absolute inset-0 h-full w-full object-cover" />
            <div aria-hidden="true" className="absolute inset-0" style={{ background: SHADE }} />
        </>
    );
}

export function ArtBanner({ seed, className = '' }: { seed: string; className?: string }) {
    return (
        <div data-art-banner="" className={`relative overflow-hidden bg-black ${className}`}>
            <ArtImg seed={seed} eager />
        </div>
    );
}

export default function EmptyScene({ seed, title, body, action }: {
    seed: string;
    title: string;
    body?: string;
    action?: ReactNode;
}) {
    return (
        <div data-empty-scene="" className="px-3 py-4 sm:px-4">
            <div className="relative isolate aspect-[4/5] w-full overflow-hidden rounded-[24px] bg-black sm:aspect-[16/10] sm:max-h-[520px]"
                style={{ boxShadow: '0 0 0 1px rgb(212 166 74 / .25)' }}>
                <ArtImg seed={seed} />
                <div className="relative flex h-full flex-col items-start justify-end p-6 text-left text-white sm:p-8">
                    <div className="max-w-[320px] text-[26px] font-extrabold leading-tight tracking-tight [text-shadow:0_2px_16px_rgba(0,0,0,.7)]">{title}</div>
                    {body && <p className="mt-2 max-w-[320px] text-[14px] leading-snug text-white/80 [text-shadow:0_1px_10px_rgba(0,0,0,.8)]">{body}</p>}
                    {action && <div className="mt-5">{action}</div>}
                </div>
            </div>
        </div>
    );
}

export const sceneActionClass = 'inline-flex h-11 items-center rounded-full px-6 text-[14px] font-bold text-black bg-[#d4a64a] ring-1 ring-black/40 shadow-[0_6px_24px_rgba(0,0,0,.55)] hover:brightness-110';
