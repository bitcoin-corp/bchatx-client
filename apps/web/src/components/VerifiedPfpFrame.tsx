import type { ReactNode } from 'react';

export const HEX_CLIP = 'polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%)';

export default function VerifiedPfpFrame({ size, children, title = 'Verified PFP: a 1Sat ordinal they hold' }: { size: number; children: ReactNode; title?: string }) {
    const ring = Math.max(2, Math.round(size / 20));
    return (
        <span
            data-verified-pfp=""
            title={title}
            className="relative inline-flex shrink-0 items-center justify-center"
            style={{ width: size, height: size, clipPath: HEX_CLIP, background: 'linear-gradient(135deg, #FFE27A 0%, #D4A017 45%, #8A6508 100%)' }}
        >
            <span className="flex items-center justify-center overflow-hidden" style={{ width: size - ring * 2, height: size - ring * 2, clipPath: HEX_CLIP }}>
                {children}
            </span>
        </span>
    );
}

export const hexImgStyle = (inner: number) => ({ width: inner, height: inner, borderRadius: 0, clipPath: HEX_CLIP });
