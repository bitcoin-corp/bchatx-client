import { BBot } from './BBot';
import { BOT_LOOK_DEFAULT, botFaceLabel, ownerInitial, type BBotColour, type BBotMood, type BBotShape } from '@/lib/bbot-set';

export default function BotAvatar({
    owner,
    size = 28,
    mood = 'idle',
    look = BOT_LOOK_DEFAULT,
    className = '',
    decorative = false,
}: {
    owner: string | null;
    size?: number | 'fill';
    mood?: BBotMood;
    look?: { shape: BBotShape; colour: BBotColour };
    className?: string;
    decorative?: boolean;
}) {
    const fill = size === 'fill';
    const badge = fill ? 0 : Math.max(12, Math.min(36, Math.round(size * 0.4)));
    return (
        <span
            data-bot-avatar={owner ?? ''}
            className={`relative inline-block shrink-0 ${className}`}
            style={fill ? { containerType: 'size' } : { width: size, height: size }}
            role={decorative ? undefined : 'img'}
            aria-label={decorative ? undefined : botFaceLabel(owner)}
            aria-hidden={decorative ? true : undefined}
            title={decorative ? undefined : botFaceLabel(owner)}
        >
            <BBot shape={look.shape} colour={look.colour} mood={mood} size={fill ? '100%' : size} compact={!fill && size < 24} seed={owner ?? undefined} />
            <span
                aria-hidden
                className="absolute grid place-items-center rounded-full font-bold leading-none"
                style={{
                    right: fill ? '-8%' : -Math.round(badge * 0.2),
                    bottom: fill ? '-8%' : -Math.round(badge * 0.2),
                    width: fill ? '40%' : badge,
                    height: fill ? '40%' : badge,
                    fontSize: fill ? '22cqw' : Math.round(badge * 0.56),
                    background: '#F5B800',
                    color: '#111',
                    boxShadow: '0 0 0 2px var(--brand-bg, #0b0b0d)',
                }}
            >
                {ownerInitial(owner)}
            </span>
        </span>
    );
}
