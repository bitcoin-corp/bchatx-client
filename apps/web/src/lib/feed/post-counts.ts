import { countLabel } from '@/lib/bchatx-shell';

export interface CountInput { replies: number; likes: number; tipped?: number; tips?: number }

export interface PostCounts {
    replies: number;
    likes: number;
    tipped: number;
    tips: number;
    show: { replies: string; likes: string };
    aria: { replies: string; likes: string; tips: string };
}

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const plural = (k: number, one: string, many: string) => `${k.toLocaleString('en-GB')} ${k === 1 ? one : many}`;

export function postCounts(p: CountInput, delta: { likes?: number; tipped?: number } = {}): PostCounts {
    const replies = n(p.replies);
    const likes = Math.max(0, n(p.likes) + (delta.likes ?? 0));
    const tipped = n(p.tipped) + n(delta.tipped);
    const tips = (n(p.tips) || (n(p.tipped) > 0 ? 1 : 0)) + (n(delta.tipped) > 0 ? 1 : 0);
    return {
        replies, likes, tipped, tips,
        show: { replies: replies ? countLabel(replies) : '', likes: likes ? countLabel(likes) : '' },
        aria: {
            replies: `Reply (${plural(replies, 'reply', 'replies')})`,
            likes: plural(likes, 'like', 'likes'),
            tips: tipped ? `${plural(tips, 'tip', 'tips')}, ${tipped.toLocaleString('en-US')} sats` : 'No tips yet',
        },
    };
}
