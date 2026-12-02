import type { ExternalFeed } from '../profile-live-rules';
import { bmoviesClipUrl } from './bmovies';
import { b0xPostUrl } from './b0x';
import { b3dPostUrl } from './b3d';
import { bradioPostUrl } from './space-posts-rules';
import { coingeekPostUrl } from './coingeek';
import { xPostUrl } from '../syndicated-x';
import { youtubePostUrl } from '../youtube-post-url';

const POST_URLS: ReadonlyArray<(txid: string) => string | null> = [bmoviesClipUrl, b0xPostUrl, b3dPostUrl, bradioPostUrl, coingeekPostUrl, xPostUrl, youtubePostUrl];

export function externalPostUrl(txid: string): string | null {
    for (const f of POST_URLS) {
        const u = f(txid);
        if (u) return u;
    }
    return null;
}

const LABELS: Readonly<Record<ExternalFeed, string>> = { bmovies: 'bMovies', b0x: 'b0-x.com', b3d: '1sat.market', bradio: 'bRadio', coingeek: 'CoinGeek', x: 'X', youtube: 'YouTube' };

export const externalLabel = (feed: ExternalFeed): string => LABELS[feed];
