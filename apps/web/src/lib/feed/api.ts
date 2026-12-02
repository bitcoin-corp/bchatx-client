import { PublicKey } from '@bsv/sdk';
import { decodeLockTx } from './lock-decode';
import { lockCandidates, type PostLock } from './locks';
import {
  groupThread,
  mergePosts,
  parseBmapFeed,
  parseBmapPost,
  parseTwetchFeed,
  threadRoot,
  TWETCH_API,
  type FeedPost,
} from './post';

export const FEED_API = process.env.NEXT_PUBLIC_FEED_API?.trim() || 'https://bmap-api-production.up.railway.app';
const WOC = 'https://api.whatsonchain.com/v1/bsv/main';

const get = async (path: string): Promise<unknown> => {
  const res = await fetch(`${FEED_API}${path}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Feed server error (${res.status})`);
  return res.json();
};

export const fetchRecent = async (page = 1, limit = 30): Promise<FeedPost[]> =>
  parseBmapFeed(await get(`/social/feed?page=${page}&limit=${limit}`));

export const fetchByBap = async (bapId: string, page = 1, limit = 30) =>
  parseBmapFeed(await get(`/social/post/bap/${encodeURIComponent(bapId)}?page=${page}&limit=${limit}`));

export const fetchByAddress = async (address: string, page = 1, limit = 30) =>
  parseBmapFeed(await get(`/social/post/address/${encodeURIComponent(address)}?page=${page}&limit=${limit}`));

export const fetchReplies = async (txid: string) => parseBmapFeed(await get(`/social/post/${txid}/reply?limit=100`));

export const searchPosts = async (q: string, limit = 50) =>
  parseBmapFeed(await get(`/social/post/search?q=${encodeURIComponent(q)}&limit=${limit}`));

export const fetchTwetch = async (limit = 60): Promise<FeedPost[]> => {
  const res = await fetch(`${TWETCH_API}/v1/feed/latest?limit=${limit}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Twetch error (${res.status})`);
  return parseTwetchFeed(await res.json(), (pk) => PublicKey.fromString(pk).toAddress());
};

export async function fetchFeed(page = 1): Promise<FeedPost[]> {
  const [recent, twetch] = await Promise.allSettled([
    fetchRecent(page),
    page === 1 ? fetchTwetch() : Promise.resolve([] as FeedPost[]),
  ]);
  if (recent.status === 'rejected') {
    if (twetch.status === 'fulfilled' && twetch.value.length) return twetch.value;
    throw recent.reason;
  }
  return mergePosts(recent.value, twetch.status === 'fulfilled' ? twetch.value : []);
}

export async function fetchThread(post: FeedPost): Promise<FeedPost[]> {
  const root = threadRoot(post);
  const jobs: Promise<FeedPost[]>[] = [fetchReplies(root)];
  if (root !== post.txid)
    jobs.push(
      get(`/social/post/${root}`).then((b) => {
        const p = parseBmapPost((b as { post?: unknown })?.post);
        return p ? [p] : [];
      }),
    );
  if (post.threadId) jobs.push(searchPosts(post.threadId, 100));
  const got = await Promise.allSettled(jobs);
  return groupThread(
    post,
    got.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
  );
}

const lockTxCache = new Map<string, Promise<PostLock | null>>();
const fetchLockTx = (lockTxid: string, postTxid: string) => {
  let p = lockTxCache.get(lockTxid);
  if (!p) {
    p = fetch(`${WOC}/tx/${lockTxid}/hex`, { signal: AbortSignal.timeout(15_000) })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`tx ${r.status}`))))
      .then((hex) => decodeLockTx(hex.trim(), postTxid));
    p.catch(() => lockTxCache.delete(lockTxid));
    lockTxCache.set(lockTxid, p);
  }
  return p;
};

export async function fetchPostLocks(postTxid: string): Promise<PostLock[]> {
  const ids = lockCandidates(await get(`/social/post/${postTxid}/like?limit=100`));
  const got = await Promise.allSettled(ids.slice(0, 40).map((id) => fetchLockTx(id, postTxid)));
  return got.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
}

export async function fetchHeight(): Promise<number> {
  const res = await fetch(`${WOC}/chain/info`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`height ${res.status}`);
  return Number(((await res.json()) as { blocks?: number }).blocks) || 0;
}
