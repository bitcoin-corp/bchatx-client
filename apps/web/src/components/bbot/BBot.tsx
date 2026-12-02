import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { bbotColourOf, bbotPalette, type BBotColour, type BBotMood, type BBotPalette, type BBotShape } from '@/lib/bbot-set';

type EyeSpec = {
    at: [[number, number], [number, number]];
    w: number;
    h: number;
    rx?: number;
    col: 'ink' | 'light';
    hl?: boolean;
    skew?: string;
};

const solid = (c: BBotPalette) => (c.ink === '#F5B800' ? '#0F1013' : c.ink);

const SHAPES: Record<BBotShape, { body: (c: BBotPalette, o: string) => ReactNode; eyes: EyeSpec }> = {
    bubble: {
        body: (c, o) => (
            <>
                <rect x="30.8" y="3" width="2.4" height="7" rx="1.2" fill={c.dark} />
                <circle className="bbot-tip" cx="32" cy="3.6" r="2.8" fill={c.light} stroke={c.dark} strokeWidth="1.5" />
                <path
                    d="M22 9 H42 A14 14 0 0 1 56 23 V32 A14 14 0 0 1 42 46 H30 L17 57 L20 45.2 A14 14 0 0 1 8 32 V23 A14 14 0 0 1 22 9 Z"
                    fill={c.main}
                    stroke={c.dark}
                    strokeWidth={o}
                    strokeLinejoin="round"
                />
            </>
        ),
        eyes: {
            at: [
                [23.5, 25.5],
                [40.5, 25.5],
            ],
            w: 8,
            h: 13,
            col: 'ink',
            hl: true,
        },
    },
    coin: {
        body: (c, o) => (
            <>
                <circle cx="32" cy="32" r="27" fill={c.main} stroke={c.dark} strokeWidth={o} />
                <circle
                    cx="32"
                    cy="32"
                    r="22.5"
                    fill="none"
                    stroke={c.dark}
                    strokeWidth="2.2"
                    strokeDasharray="1.6 2.4"
                    opacity=".55"
                />
                <path
                    d="M14 24 A19 19 0 0 1 26 13.5"
                    stroke="#fff"
                    strokeOpacity=".45"
                    strokeWidth={o}
                    fill="none"
                    strokeLinecap="round"
                />
                <rect x="15" y="25" width="34" height="14" rx="7" fill={solid(c)} />
                <path d="M27 45.5 Q32 48.5 37 45.5" stroke={c.dark} strokeWidth="2" fill="none" strokeLinecap="round" />
            </>
        ),
        eyes: {
            at: [
                [25, 32],
                [39, 32],
            ],
            w: 7,
            h: 7,
            rx: 2.6,
            col: 'light',
        },
    },
    block: {
        body: (c) => (
            <>
                <line x1="32" y1="10" x2="32" y2="5" stroke={c.dark} strokeWidth="2" strokeLinecap="round" />
                <circle className="bbot-tip" cx="32" cy="3.8" r="2.6" fill={c.light} stroke={c.dark} strokeWidth="1.5" />
                <polygon
                    points="32,10 54,21 32,32 10,21"
                    fill={c.light}
                    stroke={c.dark}
                    strokeWidth="2"
                    strokeLinejoin="round"
                />
                <polygon
                    points="10,21 32,32 32,57 10,46"
                    fill={c.main}
                    stroke={c.dark}
                    strokeWidth="2"
                    strokeLinejoin="round"
                />
                <polygon points="32,32 54,21 54,46 32,57" fill={c.mid} stroke={c.dark} strokeWidth="2" strokeLinejoin="round" />
                <polygon points="13,29.5 29,37.5 29,47 13,39" fill={solid(c)} />
                <circle className="bbot-led1" cx="40" cy="38" r="1.7" fill={c.light} />
                <circle className="bbot-led2" cx="46" cy="35" r="1.7" fill={c.light} />
            </>
        ),
        eyes: {
            at: [
                [18.25, 27.4],
                [24.25, 27.4],
            ],
            w: 4.5,
            h: 4.75,
            rx: 1,
            col: 'light',
            skew: 'matrix(1 .5 0 1 0 0)',
        },
    },
    orbit: {
        body: (c, o) => (
            <>
                <g transform="rotate(-16 32 36)">
                    <ellipse cx="32" cy="36" rx="29" ry="7.5" fill="none" stroke={c.dark} strokeWidth={o} />
                </g>
                <circle cx="32" cy="31" r="19" fill={c.main} stroke={c.dark} strokeWidth={o} />
                <ellipse cx="24.5" cy="21.5" rx="5" ry="2.6" fill="#fff" fillOpacity=".45" transform="rotate(-35 24.5 21.5)" />
                <rect x="19" y="24.5" width="26" height="11" rx="5.5" fill={solid(c)} />
                <g transform="rotate(-16 32 36)">
                    <path d="M3 36 A29 7.5 0 0 0 61 36" fill="none" stroke={c.dark} strokeWidth={o} />
                </g>
            </>
        ),
        eyes: {
            at: [
                [27, 30],
                [37, 30],
            ],
            w: 5.4,
            h: 5.4,
            col: 'light',
        },
    },
    tag: {
        body: (c, o) => (
            <>
                <path d="M13.5 29.5 C 8 26, 5 20, 7 13" stroke={c.dark} strokeWidth="1.8" fill="none" strokeLinecap="round" />
                <path
                    d="M21 12 H52 A6 6 0 0 1 58 18 V46 A6 6 0 0 1 52 52 H21 L7 32 Z"
                    fill={c.main}
                    stroke={c.dark}
                    strokeWidth={o}
                    strokeLinejoin="round"
                />
                <circle cx="17" cy="32" r="3.6" fill={solid(c)} stroke={c.dark} strokeWidth="1.2" />
                <path d="M33 43 Q38.5 46.5 44 43" stroke={c.dark} strokeWidth="2" fill="none" strokeLinecap="round" />
            </>
        ),
        eyes: {
            at: [
                [32.5, 31],
                [45.5, 31],
            ],
            w: 7,
            h: 12,
            col: 'ink',
        },
    },
};

const Eyes = ({
    spec,
    c,
    mood,
    compact,
    blinkDelay,
}: {
    spec: EyeSpec;
    c: BBotPalette;
    mood: BBotMood;
    compact: boolean;
    blinkDelay?: string;
}) => {
    const col = spec.col === 'ink' ? c.ink : c.light;
    const sw = Math.max(1.6, Math.min(spec.w, spec.h) * 0.32);
    const rx = spec.rx ?? Math.min(spec.w, spec.h) / 2;
    const shapes = spec.at.map(([x, y], i) => (
        <Fragment key={i}>
            <rect x={x - spec.w / 2} y={y - spec.h / 2} width={spec.w} height={spec.h} rx={rx} fill={col} />
            {spec.hl && !compact && <circle cx={x + 1.1} cy={y - 2.5} r="1.5" fill="#fff" fillOpacity=".9" />}
        </Fragment>
    ));
    let inner: ReactNode;
    if (mood === 'working') inner = <g className="bbot-look">{shapes}</g>;
    else if (mood === 'typing') {
        const [[x0, y], [x1]] = spec.at;
        const r = Math.max(1.3, Math.min(spec.w, spec.h) * 0.32);
        inner = [x0, (x0 + x1) / 2, x1].map((x, i) => (
            <circle key={i} className={`bbot-dot bbot-d${i + 1}`} cx={x} cy={y} r={r} fill={col} />
        ));
    } else if (mood === 'done' || mood === 'sleep') {
        const [up, down] = mood === 'done' ? [0.14, -0.46] : [0.05, 0.32];
        inner = spec.at.map(([x, y], i) => (
            <path
                key={i}
                d={`M${x - spec.w / 2 + 0.4} ${y + spec.h * up} Q${x} ${y + spec.h * down} ${x + spec.w / 2 - 0.4} ${y + spec.h * up}`}
                stroke={col}
                strokeWidth={sw}
                fill="none"
                strokeLinecap="round"
            />
        ));
    } else
        inner = (
            <g className="bbot-blink" style={blinkDelay ? { animationDelay: blinkDelay } : undefined}>
                {shapes}
            </g>
        );
    return <g transform={spec.skew}>{inner}</g>;
};

const seeded = (seed: string | undefined, span: number) => {
    if (!seed) return undefined;
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `${((h % (span * 10)) / 10).toFixed(1)}s`;
};

export const BBot = ({
    shape = 'bubble',
    colour = 'gold',
    mood = 'idle',
    size = 28,
    title,
    compact = false,
    seed,
    className,
    style,
}: {
    shape?: BBotShape;
    colour?: BBotColour | string;
    mood?: BBotMood;
    size?: number | string;
    title?: string;
    compact?: boolean;
    seed?: string;
    className?: string;
    style?: CSSProperties;
}) => {
    const s = SHAPES[shape] ?? SHAPES.bubble;
    const c = bbotPalette(bbotColourOf(colour));
    const bob = mood === 'idle' ? seeded(seed, 3.2) : undefined;
    return (
        <svg
            viewBox="0 0 64 64"
            width={size}
            height={size}
            className={`bbot bbot-st-${mood}${className ? ` ${className}` : ''}`}
            style={style}
            role={title ? 'img' : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
        >
            <g className="bbot-body" style={bob ? { animationDelay: bob } : undefined}>
                {s.body(c, compact ? '3.2' : '2.5')}
                <Eyes spec={s.eyes} c={c} mood={mood} compact={compact} blinkDelay={seeded(seed, 5.5)} />
            </g>
            {mood === 'sleep' && (
                <>
                    <text
                        className="bbot-zz"
                        x="50"
                        y="13"
                        fontSize="10"
                        fontWeight="800"
                        fill={c.dark}
                        fontFamily="Inter, system-ui, sans-serif"
                    >
                        z
                    </text>
                    <text
                        className="bbot-zz bbot-zz2"
                        x="55"
                        y="9"
                        fontSize="7"
                        fontWeight="800"
                        fill={c.dark}
                        fontFamily="Inter, system-ui, sans-serif"
                    >
                        z
                    </text>
                </>
            )}
        </svg>
    );
};
