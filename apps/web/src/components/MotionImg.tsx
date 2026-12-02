'use client';

import { useState, useSyncExternalStore, type ImgHTMLAttributes, type Ref } from 'react';
import { avatarSrcFor } from '@/lib/avatar-upload';

const REDUCE = '(prefers-reduced-motion: reduce)';
const subscribeReduce = (cb: () => void) => {
    const mq = window.matchMedia?.(REDUCE);
    mq?.addEventListener('change', cb);
    return () => mq?.removeEventListener('change', cb);
};

export function useReducedMotion(): boolean {
    return useSyncExternalStore(subscribeReduce, () => !!window.matchMedia?.(REDUCE).matches, () => false);
}

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src: string; motion: 'hero' | 'list'; ref?: Ref<HTMLImageElement> };

export default function MotionImg({ src, motion, alt = '', onMouseEnter, onMouseLeave, onFocus, onBlur, onPointerDown, onPointerUp, onPointerCancel, ...rest }: Props) {
    const reducedMotion = useReducedMotion();
    const [active, setActive] = useState(false);
    const shown = avatarSrcFor(src, { moving: motion === 'hero' || active, reducedMotion });
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            {...rest}
            alt={alt}
            src={shown}
            onMouseEnter={(e) => { setActive(true); onMouseEnter?.(e); }}
            onMouseLeave={(e) => { setActive(false); onMouseLeave?.(e); }}
            onFocus={(e) => { setActive(true); onFocus?.(e); }}
            onBlur={(e) => { setActive(false); onBlur?.(e); }}
            onPointerDown={(e) => { setActive(true); onPointerDown?.(e); }}
            onPointerUp={(e) => { if (e.pointerType !== 'mouse') setActive(false); onPointerUp?.(e); }}
            onPointerCancel={(e) => { setActive(false); onPointerCancel?.(e); }}
        />
    );
}
