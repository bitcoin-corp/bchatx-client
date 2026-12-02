import type { FeedPost } from './post';
import type { FeedMedia } from './media';

export const B0X_ORIGIN = 'https://www.b0-x.com';
export const B0X_PREFIX = 'b0x:';

type B0xItem = {
    slug: string;
    path: string;
    text: string;
    at: string;
    media: { video?: string; image: string }[];
};

export const B0X_ITEMS: readonly B0xItem[] = [
    {
        slug: 'clawminer-store', path: '/clawminer-store', at: '2026-02-20T23:37:15Z',
        text: 'ClawMiner Store — Devices, Accessories & Merch\n\nShop the full ClawMiner lineup: the $402 mining phone, Claw Cradle dock, rugged cases, and branded merch.',
        media: [{ image: '/images/claw-miner/phone-1.jpg' }, { image: '/images/claw-miner/phone-2.jpg' }, { image: '/images/claw-miner/phone-3.jpg' }, { image: '/images/claw-miner/pack-1.jpg' }],
    },
    {
        slug: 'whats-in-the-box', path: '/announce', at: '2026-02-17T13:40:00Z',
        text: "What's in the box\n\nThe $402 price isn't arbitrary. It's the HTTP status code that was reserved for digital payments in 1997 and never implemented. The device mines $402 tokens. The price IS the token.",
        media: [{ video: '/videos/packaging/CM-pack-4.mp4', image: '/images/packaging/CM-pack-4.jpg' }],
    },
    {
        slug: 'announce', path: '/announce', at: '2026-02-17T13:38:32Z',
        text: 'ClawMiner x402 — The First X Protocol Node\n\nA $402 device that indexes the web, executes contracts, and earns money. No blockchain knowledge required.',
        media: [{ video: '/videos/packaging/CM-pack-1.mp4', image: '/images/packaging/CM-pack-1.jpg' }],
    },
    {
        slug: 'trading-loop', path: '/claw-miner', at: '2026-02-16T12:00:00Z',
        text: 'The trading loop\n\nDiscover → Evaluate → Acquire → Serve → Earn. Early buyers earn more per serve. Late buyers join proven demand. Your agent finds the sweet spot.',
        media: [{ video: '/videos/claw-miner/claw-miner-2.mp4', image: '/images/claw-miner/phone-2.jpg' }],
    },
    {
        slug: 'claw-miner', path: '/claw-miner', at: '2026-02-16T11:52:07Z',
        text: 'ClawMiner — The Agentic x402 Miner\n\nThe b0x was always a distributed MCP server. The ClawMiner gives it a brain — OpenClaw AI agent, dynamic $402 mining, speculative x402 trading. An autonomous economic agent on a private encrypted mesh.',
        media: [{ video: '/videos/claw-miner/claw-miner-1.mp4', image: '/images/claw-miner/device-1.jpg' }],
    },
    {
        slug: 'content', path: '/content', at: '2026-02-15T16:02:26Z',
        text: 'Tokens are programs. Your b0x plays them.\n\nProgrammatic content tokens that ship with your b0x402 subscription. Your box plays tokens like a CD player plays discs.',
        media: [{ video: '/videos/vexvoid/vexvoid-hero.mp4', image: '/images/vexvoid/concept-1.jpg' }],
    },
    {
        slug: 'b0x', path: '/', at: '2026-02-14T18:38:47Z',
        text: "$402 b0x — Run Bitcoin's Application Layer\n\nHosted SPV node with token mining, identity, payments, conditions, VPN mesh, DNS-DEX domain, and app forks. $402 one-time + $1/day.",
        media: [{ video: '/videos/claw-miner/claw-miner-14.mp4', image: '/images/claw-miner/phone-1.jpg' }],
    },
];

const bySlug = new Map(B0X_ITEMS.map((i) => [i.slug, i]));

export function b0xPostUrl(txid: string): string | null {
    if (!txid.startsWith(B0X_PREFIX)) return null;
    const item = bySlug.get(txid.slice(B0X_PREFIX.length));
    return item ? `${B0X_ORIGIN}${item.path}` : null;
}

function toMedia(m: B0xItem['media'][number]): FeedMedia {
    const image = `${B0X_ORIGIN}${m.image}`;
    return m.video
        ? { kind: 'video', src: `${B0X_ORIGIN}${m.video}`, mime: 'video/mp4', thumb: image, poster: image, ref: null }
        : { kind: 'image', src: image, mime: 'image/jpeg', thumb: image, ref: null };
}

export function b0xPosts(author: FeedPost['author']): FeedPost[] {
    return B0X_ITEMS.map((i): FeedPost => ({
        txid: `${B0X_PREFIX}${i.slug}`,
        text: i.text,
        images: [],
        media: i.media.map(toMedia),
        links: [],
        app: 'b0-x.com',
        source: 'b0x',
        external: 'b0x',
        threadId: null,
        replyTo: null,
        author,
        at: Date.parse(i.at),
        likes: 0,
        replies: 0,
    })).sort((a, b) => b.at - a.at);
}
