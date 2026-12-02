import type { FeedPost } from './feed/post';

export const X_PREFIX = 'x:';

export type SyndicatedAccountRow = {
    x_handle: string; x_user_id: string | null; display_name: string; avatar_url: string | null; banner_url: string | null;
    bio: string; website: string | null; location: string; bchatx_handle: string | null; published: boolean; claimed_by: string | null;
};
export type SyndicatedPostRow = {
    tweet_id: string; x_handle: string; text: string; posted_at: string; sensitive: boolean;
    media: { kind?: unknown; src?: unknown; poster?: unknown }[] | null;
};

const httpsOnly = (v: unknown): string | null => (typeof v === 'string' && /^https:\/\/[^\s"<>]+$/.test(v) ? v : null);

export function xPostUrl(txid: string): string | null {
    if (!txid.startsWith(X_PREFIX)) return null;
    const m = /^x:([A-Za-z0-9_]{1,15})\/(\d{5,25})$/.exec(txid);
    return m ? `https://x.com/${m[1]}/status/${m[2]}` : null;
}

export const xProfileUrl = (handle: string): string => `https://x.com/${encodeURIComponent(handle)}`;

export function syndicatedPosts(a: SyndicatedAccountRow, rows: SyndicatedPostRow[]): FeedPost[] {
    const author = { address: '', bapId: null, name: a.display_name || a.x_handle, avatar: httpsOnly(a.avatar_url) } as FeedPost['author'];
    return rows.map((r) => {
        const media = (Array.isArray(r.media) ? r.media : []).flatMap((m) => {
            const src = httpsOnly(m?.src);
            if (!src) return [];
            const video = m?.kind === 'video';
            const poster = httpsOnly(m?.poster);
            return [{ kind: video ? 'video' : 'image', src, mime: video ? 'video/mp4' : 'image/jpeg', thumb: video ? poster : src, ref: null, poster }];
        }) as FeedPost['media'];
        return {
            txid: `${X_PREFIX}${a.x_handle}/${r.tweet_id}`,
            text: r.text,
            images: [],
            media,
            links: [],
            app: 'x',
            source: 'other',
            external: 'x',
            threadId: null,
            replyTo: null,
            author,
            at: Date.parse(r.posted_at),
            likes: 0,
            replies: 0,
            ...(r.sensitive ? { sensitive: true } : {}),
        } as unknown as FeedPost;
    }).filter((p) => Number.isFinite(p.at));
}

export const xPostsForTab = (posts: FeedPost[], tab: 'posts' | 'media'): FeedPost[] =>
    tab === 'media' ? posts.filter((p) => (p.media?.length ?? 0) > 0) : posts;

const REFUSES_CRYPTO = /\b(no|not|never|anti|zero|hate)[\s-]*(crypto|nfts?|bitcoin|web3)\b|\bwant(s)? nothing to do with (crypto|bitcoin|nfts?)/i;
export const holdReasonFor = (bio: string): string | null => (REFUSES_CRYPTO.test(bio) ? 'bio refuses crypto' : null);

export type XUser = {
    id: string; name: string; username: string; description?: string; location?: string;
    profile_image_url?: string; profile_banner_url?: string;
    entities?: { url?: { urls?: { expanded_url?: string }[] } };
};

export function accountRow(u: XUser, grp: 'friend' | 'following', published: boolean) {
    const bio = (u.description || '').slice(0, 400);
    const hold = holdReasonFor(bio);
    return {
        x_handle: u.username.toLowerCase(),
        x_user_id: u.id,
        display_name: u.name.slice(0, 100),
        bio,
        location: (u.location || '').slice(0, 100),
        website: u.entities?.url?.urls?.[0]?.expanded_url || null,
        avatar_url: u.profile_image_url?.replace('_normal.', '_400x400.') ?? null,
        banner_url: u.profile_banner_url ?? null,
        grp,
        published: published && !hold,
        hold_reason: hold,
    };
}

export function keepPaging(pageHandles: string[], known: ReadonlySet<string>, readsSoFar: number, cap: number): boolean {
    if (readsSoFar >= cap || !pageHandles.length) return false;
    const fresh = pageHandles.filter((h) => !known.has(h.toLowerCase())).length;
    return fresh / pageHandles.length > 0.1;
}
