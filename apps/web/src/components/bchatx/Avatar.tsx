'use client';

import { useState } from 'react';
import MotionImg from '@/components/MotionImg';
import { bavatarSrc } from '@/lib/bavatar/url';
import VerifiedPfpFrame, { hexImgStyle } from '@/components/VerifiedPfpFrame';
import BotAvatar from '@/components/bbot/BotAvatar';
import { botOwnerOf } from '@/lib/bbot-set';

export function Avatar({ src: own, name, size, motion = 'list', verified = false }: { src: string | null; name: string; size: number; motion?: 'hero' | 'list'; verified?: boolean }) {
    const gold = bavatarSrc(name);
    const [failed, setFailed] = useState<readonly string[]>([]);
    const src = [own, gold].find((u): u is string => !!u && !failed.includes(u)) ?? null;
    const fail = (u: string) => setFailed((f) => (f.includes(u) ? f : [...f, u]));
    const checkLoaded = (img: HTMLImageElement | null) => { if (img && src && img.complete && img.naturalWidth === 0) fail(src); };
    const botOwner = botOwnerOf(name);
    if (botOwner) return <BotAvatar owner={botOwner} size={size} />;
    if (src && verified && src === own) {
        const inner = size - Math.max(2, Math.round(size / 20)) * 2;
        return (
            <VerifiedPfpFrame size={size}>
                <MotionImg key={src} ref={checkLoaded} motion={motion} src={src} alt="" width={inner} height={inner} className="shrink-0 object-cover" style={hexImgStyle(inner)}
                    onError={() => fail(src)} />
            </VerifiedPfpFrame>
        );
    }
    if (src) {
        return <MotionImg key={src} ref={checkLoaded} motion={motion} src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }}
            onError={() => fail(src)} />;
    }
    return (
        <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full font-bold uppercase"
            style={{ width: size, height: size, background: 'var(--brand-card)', color: 'var(--brand-accent)', fontSize: size * 0.4 }}>
            {name.replace(/^\$/, '').slice(0, 1)}
        </span>
    );
}
