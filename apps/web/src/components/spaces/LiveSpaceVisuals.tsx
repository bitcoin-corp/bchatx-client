import { CoverImg } from '@/components/spaces/CoverImg';
import { bavatarSrc } from '@/lib/bavatar/url';

export function LiveBadge({ small }: { small?: boolean }) {
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-red-600 font-extrabold uppercase tracking-widest text-white ${small ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'}`}>
            <span data-space-live-dot="" className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
            Live
        </span>
    );
}

export function SpeakingBars({ color = 'var(--brand-accent,#FFD24D)', size = 12 }: { color?: string; size?: number }) {
    const w = Math.max(2, Math.round(size / 5));
    return (
        <span data-space-bars="" aria-hidden className="inline-flex items-end" style={{ height: size, gap: w / 1.5 }}>
            {[0, 1, 2].map((i) => <span key={i} className="block rounded-full" style={{ width: w, height: size, background: color }} />)}
        </span>
    );
}

export function SpaceCover({ src, seed, className = '', children }: { src: string | null; seed: string; className?: string; children?: React.ReactNode }) {
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const hue = 20 + (h % 40);
    return (
        <div className={`relative overflow-hidden ${className}`}
            style={{ background: `radial-gradient(120% 140% at 0% 0%, hsl(${hue} 70% 22%) 0%, #121318 55%, #0A0B0D 100%)` }}>
            {src && <CoverImg src={src} />}
            <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(10,11,13,.15) 0%, rgba(10,11,13,.55) 60%, rgba(10,11,13,.9) 100%)' }} />
            <div className="relative h-full">{children}</div>
        </div>
    );
}

export function Face({ src: own, name, size, ring }: { src: string | null; name: string; size: number; ring?: string }) {
    const src = own || bavatarSrc(name);
    const style = { width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined } as const;
    if (src) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={style} />;
    }
    return (
        <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full font-bold uppercase"
            style={{ ...style, background: 'var(--brand-edge,#2b2f36)', color: 'var(--brand-accent,#FFD24D)', fontSize: size * 0.42 }}>
            {name.replace(/^\$/, '').slice(0, 1)}
        </span>
    );
}

export function FaceStack({ faces, size = 24, ring = 'var(--brand-bg,#0A0B0D)' }: { faces: { src: string | null; name: string }[]; size?: number; ring?: string }) {
    return (
        <span className="flex">
            {faces.map((f, i) => (
                <span key={i} className="rounded-full" style={{ marginLeft: i ? -size / 3 : 0, zIndex: faces.length - i }}>
                    <Face src={f.src} name={f.name} size={size} ring={ring} />
                </span>
            ))}
        </span>
    );
}

export const listeningLabel = (n: number) => (n === 1 ? '1 listening' : `${n.toLocaleString('en-GB')} listening`);
