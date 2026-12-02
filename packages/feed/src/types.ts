/** Wire types for the bChatX public APIs. Fields the server may add later are allowed. */

export type FeedSource =
    | 'all' | 'bchat' | 'treechat' | 'twetch' | 'peck' | 'fwetch' | 'hodlocker' | 'relayx' | 'coingeek' | 'other';

export interface FeedAuthor {
    address: string;
    bapId: string | null;
    name: string;
    avatar: string | null;
    handle?: string | null;
    [extra: string]: unknown;
}

export interface FeedMediaItem {
    kind?: string;
    src?: string;
    mime?: string;
    [extra: string]: unknown;
}

/** One post on the public timeline (GET /api/feed/timeline). */
export interface FeedPost {
    txid: string;
    text: string;
    app: string;
    source: string;
    author: FeedAuthor;
    /** ms since epoch */
    at: number;
    likes: number;
    replies: number;
    replyTo: string | null;
    threadId: string | null;
    images: { src: string; mime: string }[];
    media: FeedMediaItem[];
    links: unknown[];
    [extra: string]: unknown;
}

export interface TimelinePage {
    posts: FeedPost[];
    /** Opaque cursor for the next (older) page, or null at the end. */
    next: string | null;
    [extra: string]: unknown;
}

/** GET /api/feed/post/<txid>: the post, the post it answers, and its replies. */
export interface PostThread {
    post: FeedPost;
    parent: FeedPost | null;
    replies: FeedPost[];
    [extra: string]: unknown;
}

export interface PublicRoomAuthor {
    handle: string;
    display: string | null;
    avatarUrl: string | null;
}

/** One message from GET /api/public/rooms/<ticker>/messages. */
export interface PublicRoomMessage {
    /** The original message's id: stable across edits, so merge by id. */
    id: string;
    author: PublicRoomAuthor;
    text: string;
    /** ISO time the message was first written. */
    createdAt: string;
    kind: 'text' | 'agent';
    replyTo?: string;
    edited?: true;
}

export interface PublicRoomPage {
    ticker: string;
    name: string;
    /** Where a reader goes to join the room on bChatX. */
    joinUrl: string;
    /** Newest first for a page; oldest first for a `since` poll. */
    messages: PublicRoomMessage[];
    /** Pass as `before` to read older messages; null when there are none. */
    nextCursor: string | null;
    /** Pass as `since` to poll for newer messages. */
    latestCursor: string | null;
    hasNewer?: boolean;
}
