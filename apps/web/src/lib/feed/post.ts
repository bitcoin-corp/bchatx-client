import { sourceOf, type Source } from './sources';
import { externalPostUrl } from './external-urls';
import type { ExternalFeed } from '../profile-live-rules';
import {
  dedupeMedia,
  isPosterName,
  mediaFromB,
  mediaFromMap,
  mediaFromText,
  refToOutpoint,
  type FeedMedia,
  type LinkEmbed,
} from './media';

export const MAX_POST_CHARS = 2000;
export const MAX_DISPLAY_CHARS = 10_400;

export const isThreadId = (t: string | null | undefined): t is string =>
  !!t && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t);

export const isTxid = (t: string | null | undefined): t is string => !!t && /^[0-9a-f]{64}$/i.test(t);

const bareName = (paymail: string) => paymail.replace(/@(?:bwallet|bchat)[.a-z]*$/i, '');

export type Author = {
  address: string;
  bapId: string | null;
  name: string;
  avatar: string | null;
  handle?: string | null;
  social?: { provider: string; handle: string } | null;
  plus?: boolean;
  verifiedPfp?: boolean;
  brand?: 'b' | null;
  agent?: { owner: string; bot?: boolean } | null;
};
export type FeedImage = { src: string; mime: string };
export { FEED_APP, SOURCES, sourceLabel, sourceOf, sourceUrl, type Source } from './sources';

export type FeedPost = {
  txid: string;
  text: string;
  images: FeedImage[];
  media: FeedMedia[];
  links: LinkEmbed[];
  app: string;
  source: Source;
  threadId: string | null;
  replyTo: string | null;
  author: Author;
  at: number;
  likes: number;
  replies: number;
  twetchId?: number;
  tipped?: number;
  tips?: number;
  likedAt?: number;
  language?: 'slur' | 'strong' | null;
  external?: ExternalFeed;
  credit?: { via: string; profileUrl: string; originalUrl: string };
  space?: SpacePostInfo;
  locked?: { priceCents: number };
  imported?: { at: string; url: string };
};

export type SpacePostInfo = {
  kind: 'live' | 'upcoming' | 'recording';
  ticker: string;
  roomName: string;
  title: string;
  host: string | null;
  hostName: string | null;
  hostAvatar: string | null;
  listeners: number;
  speakers: number;
  stage: { handle: string; avatar: string | null }[];
  entryLine: string | null;
  url: string;
  startsAt: string;
  duration: number | null;
  owned: boolean;
  previewUrl: string | null;
  blurb?: string | null;
};

type Rec = Record<string, unknown>;
const asRec = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asStr = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

export function mediaUrl(ref: string, ordfs = 'https://ordfs.network'): string | null {
  const r = ref.trim();
  if (/^https:\/\//i.test(r)) return r;
  const m = r.match(/^(?:b|1sat|ord):\/\/([0-9a-f]{64})(?:[._](\d+))?/i);
  if (m) return `${ordfs}/${m[1]}_${m[2] ?? '0'}`;
  const f = r.match(/^bitfs:\/\/([0-9a-f]{64})\.out\.(\d+)/i);
  if (f) return `${ordfs}/${f[1]}_${f[2]}`;
  return null;
}

export type Identity = { name: string; avatar: string | null };

export function parseIdentity(raw: unknown): Identity {
  let o: Rec = {};
  if (typeof raw === 'string') {
    try {
      o = asRec(JSON.parse(raw));
    } catch {
      o = {};
    }
  } else o = asRec(raw);
  const name =
    asStr(o.alternateName) || asStr(o.name) || [asStr(o.givenName), asStr(o.familyName)].filter(Boolean).join(' ');
  const img = asStr(o.image) || asStr(o.logo);
  return { name: name.trim().slice(0, 60), avatar: img ? mediaUrl(img) : null };
}

export function signerIndex(signers: unknown): Map<string, Identity & { bapId: string }> {
  const out = new Map<string, Identity & { bapId: string }>();
  for (const s of asArr(signers)) {
    const r = asRec(s);
    const bapId = asStr(r.idKey);
    if (!bapId) continue;
    const id = parseIdentity(r.identity);
    const addrs = [
      asStr(r.currentAddress),
      asStr(r.rootAddress),
      ...asArr(r.addresses).map((a) => asStr(asRec(a).address)),
    ];
    for (const a of addrs) if (a) out.set(a, { ...id, bapId });
  }
  return out;
}

export const shortAddress = (a: string) => (a.length > 12 ? `${a.slice(0, 5)}…${a.slice(-4)}` : a);

export function parseBmapPost(
  doc: unknown,
  signers = new Map<string, Identity & { bapId: string }>(),
  meta?: Rec,
): FeedPost | null {
  const d = asRec(doc);
  const txid = asStr(asRec(d.tx).h) || asStr(d._id);
  if (!isTxid(txid)) return null;
  const maps = asArr(d.MAP).map(asRec);
  const map = maps.find((m) => asStr(m.type)) ?? maps[0] ?? {};
  const type = asStr(map.type);
  if (type && type !== 'post' && type !== 'reply') return null;
  let text = '';
  const fromB: FeedMedia[] = [];
  const posters: string[] = [];
  asArr(d.B)
    .map(asRec)
    .forEach((b, i) => {
      const mime = (asStr(b['content-type']) || asStr(b.mediaType)).toLowerCase();
      const content = asStr(b.content);
      if (mime.startsWith('text/')) {
        if (!text && content) text = content;
        return;
      }
      const m = mediaFromB({ mime, content, filename: asStr(b.filename) }, txid, i);
      if (!m) return;
      if (m.kind === 'image' && isPosterName(asStr(b.filename))) posters.push(m.thumb ?? m.src);
      else fromB.push(m);
    });
  const comment = asStr(map.comment);
  if (!text && comment && comment !== 'null') text = comment;
  const fromText = mediaFromText(text);
  const media = dedupeMedia([...fromB, ...mediaFromMap(map), ...fromText.media]);
  const video = media.find((m) => m.kind === 'video');
  if (video && posters[0]) video.poster = posters[0];
  text = fromText.text;
  if (!text && !media.length) return null;
  const images: FeedImage[] = media.filter((m) => m.kind === 'image').map((m) => ({ src: m.src, mime: m.mime }));
  const ctx = asStr(map.context);
  const app = asStr(map.app);
  const source = sourceOf(app);
  const parent =
    asStr(map.tx) || (ctx === 'tx' ? asStr(map.contextValue) : '') || (source === 'twetch' ? asStr(map.reply) : '');
  const aip = asRec(asArr(d.AIP)[0]);
  const address = asStr(aip.address) || asStr(asRec(asRec(asRec(asArr(d.in)[0]).xput).e).a);
  const signer = address ? signers.get(address) : undefined;
  const bapId = signer?.bapId || asStr(map.bapID) || null;
  const twetchUser = source === 'twetch' && /^\d+$/.test(asStr(map.mb_user)) ? `Twetch user ${asStr(map.mb_user)}` : '';
  const name =
    signer?.name ||
    asStr(map.username).slice(0, 60) ||
    bareName(asStr(map.paymail)) ||
    twetchUser ||
    shortAddress(address || txid);
  const created = Date.parse(asStr(map.treechat_created_at));
  const ts = created || Number(d.timestamp) || Number(asRec(d.blk).t) * 1000 || 0;
  const threadId = asStr(map.treechat_thread_id);
  const m = asRec(meta);
  const priceCents = Number(asStr(map.price_cents));
  const locked = asStr(map.locked) === '1' && Number.isInteger(priceCents) && priceCents >= 1 && priceCents <= 10_000
    ? { priceCents } : null;
  const srcAt = asStr(map.source_at), srcUrl = asStr(map.source_url);
  const imported = asStr(map.source) === 'x' && !Number.isNaN(Date.parse(srcAt)) && /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{1,25}$/.test(srcUrl)
    ? { at: srcAt, url: srcUrl } : null;
  return {
    ...(locked ? { locked } : {}),
    ...(imported ? { imported } : {}),
    txid: txid.toLowerCase(),
    text: text.slice(0, MAX_DISPLAY_CHARS),
    images,
    media,
    links: fromText.links,
    app,
    source,
    threadId: isThreadId(threadId) ? threadId.toLowerCase() : null,
    replyTo: isTxid(parent) ? parent.toLowerCase() : null,
    author: { address, bapId, name, avatar: signer?.avatar ?? null },
    at: ts > 1e12 ? ts : ts * 1000,
    likes: Number(m.likes) || 0,
    replies: Number(m.replies) || 0,
    ...(Number(m.tipped) > 0 ? { tipped: Number(m.tipped) } : {}),
    ...(Number(m.tips) > 0 ? { tips: Number(m.tips) } : {}),
  };
}

export function parseBmapFeed(body: unknown): FeedPost[] {
  const b = asRec(body);
  const signers = signerIndex(b.signers);
  const meta = new Map(asArr(b.meta).map((m) => [asStr(asRec(m).tx), asRec(m)] as const));
  const seen = new Set<string>();
  const out: FeedPost[] = [];
  for (const doc of asArr(b.results)) {
    const p = parseBmapPost(doc, signers);
    if (!p || seen.has(p.txid)) continue;
    const m = meta.get(p.txid);
    if (m) {
      p.likes = Number(m.likes) || 0;
      p.replies = Number(m.replies) || 0;
      if (Number(m.tipped) > 0) p.tipped = Number(m.tipped);
      if (Number(m.tips) > 0) p.tips = Number(m.tips);
    }
    seen.add(p.txid);
    out.push(p);
  }
  return out.sort((a, b) => b.at - a.at);
}

export const avatarSeed = (a: Pick<Author, 'address' | 'name' | 'bapId'>, source?: Source): string =>
  source === 'treechat' && !a.bapId ? `tc:${a.name.toLowerCase()}` : a.address || a.name;

export function mergePosts(...lists: FeedPost[][]): FeedPost[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((p) => !seen.has(p.txid) && !!seen.add(p.txid))
    .sort((a, b) => b.at - a.at);
}

export const threadRoot = (p: FeedPost): string => (p.source === 'treechat' && p.replyTo ? p.replyTo : p.txid);

export function groupThread(post: FeedPost, candidates: FeedPost[]): FeedPost[] {
  const root = threadRoot(post);
  const inThread = (p: FeedPost) =>
    post.threadId ? p.threadId === post.threadId || p.txid === root : p.txid === root || p.replyTo === root;
  return mergePosts([post], candidates.filter(inThread)).sort((a, b) => a.at - b.at);
}

export function filterFeed(
  posts: FeedPost[],
  source: Source | 'all',
  isFollowed: (a: Author) => boolean = () => false,
): FeedPost[] {
  const kept = source === 'all' ? posts : posts.filter((p) => p.source === source);
  const rank = (p: FeedPost) => (isFollowed(p.author) ? 0 : 1);
  return [...kept].sort((a, b) => rank(a) - rank(b) || b.at - a.at);
}

export function parseLikes(body: unknown, myAddresses: string[] = []): { count: number; mine: boolean } {
  const results = asArr(asRec(body).results).map(asRec);
  const mine = results.some((r) => myAddresses.includes(asStr(asRec(asArr(r.AIP)[0]).address)));
  return { count: Number(asRec(body).count) || results.length, mine };
}

export const feedTimeLabel = (ms: number, now = Date.now()): string => {
  if (!ms) return '';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const TWETCH_API = 'https://api.twetch.com';

export function twetchMediaUrl(ref: string): string | null {
  const r = ref.trim();
  if (/^https:\/\//i.test(r)) return r;
  const m = r.match(/^(?:b:\/\/)?([0-9a-f]{64})(?:@(\d+))?$/i);
  if (!m) return null;
  return `${TWETCH_API}/v1/media/${m[1].toLowerCase()}${m[2] ? `-o${m[2]}` : ''}.jpg?v=4`;
}

type TwetchCtx = { users: Rec; replyPosts: Rec; addressOf: (pubKey: string) => string };

const posId = (v: unknown): number | undefined => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

function parseTwetchItem(item: unknown, c: TwetchCtx): FeedPost | null {
  const p = asRec(item);
  const txid = asStr(p.txid).toLowerCase();
  if (asStr(p.type) !== 'post' || !isTxid(txid)) return null;
  const fromText = mediaFromText(asStr(p.content).trim());
  const text = fromText.text;
  let files: unknown[] = [];
  try {
    files = asArr(typeof p.files === 'string' ? JSON.parse(p.files) : p.files);
  } catch {
    files = [];
  }
  const images: FeedImage[] = files
    .map((f) => twetchMediaUrl(asStr(f)))
    .filter((u): u is string => !!u)
    .slice(0, 4)
    .map((src) => ({ src, mime: 'image/jpeg' }));
  const fileMedia: FeedMedia[] = files
    .map((f) => ({ url: twetchMediaUrl(asStr(f)), ref: refToOutpoint(asStr(f).replace(/@\d+$/, '')) }))
    .filter((f): f is { url: string; ref: string | null } => !!f.url)
    .slice(0, 4)
    .map((f) => ({ kind: 'image', src: f.url, mime: 'image/jpeg', thumb: null, ref: f.ref }));
  const media = dedupeMedia([...fileMedia, ...fromText.media]);
  if (!text && !media.length) return null;
  const uid = asStr(p.userId);
  const u = asRec(c.users[uid]);
  let address = '';
  try {
    address = asStr(u.publicKey) ? c.addressOf(asStr(u.publicKey)) : '';
  } catch {
    address = '';
  }
  const icon = asStr(u.icon);
  const parent = asStr(asRec(c.replyPosts[asStr(p.replyPostId)]).txid);
  const twetchId = posId(p.id);
  return {
    txid,
    text: text.slice(0, MAX_POST_CHARS * 2),
    images,
    media,
    links: fromText.links,
    app: 'twetch',
    source: 'twetch',
    threadId: null,
    replyTo: isTxid(parent) ? parent.toLowerCase() : null,
    author: {
      address: address || `twetch:${uid}`,
      bapId: null,
      name: asStr(u.name).trim().slice(0, 60) || `Twetch user ${uid}`,
      avatar: icon ? twetchMediaUrl(icon) : null,
    },
    at: Number(p.postedAtMs) || Number(p.createdAtMs) || 0,
    likes: Number(p.numLikes) || 0,
    replies: Number(p.numReplies) || 0,
    ...(twetchId ? { twetchId } : {}),
  };
}

export function parseTwetchFeed(body: unknown, addressOf: (pubKey: string) => string = () => ''): FeedPost[] {
  const b = asRec(body);
  const c: TwetchCtx = { users: asRec(b.users), replyPosts: asRec(b.replyPosts), addressOf };
  const seen = new Set<string>();
  const out: FeedPost[] = [];
  for (const item of asArr(b.data)) {
    const p = parseTwetchItem(item, c);
    if (!p || seen.has(p.txid)) continue;
    seen.add(p.txid);
    out.push(p);
  }
  return out.sort((a, b) => b.at - a.at);
}

export function parseTwetchPost(body: unknown, addressOf: (pubKey: string) => string = () => ''): FeedPost | null {
  const b = asRec(body);
  const post = asRec(b.post);
  const author = asRec(b.author);
  return parseTwetchItem(post, { users: { [asStr(post.userId) || asStr(author.id)]: author }, replyPosts: {}, addressOf });
}

export const postHref = (p: Pick<FeedPost, 'txid' | 'twetchId'>): string =>
  externalPostUrl(p.txid) ?? `/feed/p/${p.txid}${p.twetchId ? `?tw=${p.twetchId}` : ''}`;
