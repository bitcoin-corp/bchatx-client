/** A syndicated YouTube video appears in the feed with the id `yt:<videoId>`; this is its watch URL. */
export const YT_PREFIX = 'yt:';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function youtubePostUrl(txid: string): string | null {
    if (!txid.startsWith(YT_PREFIX)) return null;
    const id = txid.slice(YT_PREFIX.length);
    return VIDEO_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}
