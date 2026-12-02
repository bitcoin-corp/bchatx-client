export type Source = 'bchat' | 'treechat' | 'twetch' | 'peck' | 'fwetch' | 'hodlocker' | 'relayx' | 'bmovies' | 'b0x' | 'b3d' | 'bradio' | 'coingeek' | 'other';

export const OFF_CHAIN_SOURCES: readonly Source[] = ['bmovies', 'b0x', 'b3d', 'bradio'];

export const FEED_APP = 'bChat';
export const BCHAT_APPS: readonly string[] = ['bchat', 'bwallet'];

import { bmoviesClipUrl } from './bmovies';
import { b0xPostUrl } from './b0x';
import { b3dPostUrl } from './b3d';
import { bradioPostUrl } from './space-posts-rules';
import { coingeekPostUrl } from './coingeek';

export type SourceInfo = {
  id: Source;
  label: string;
  icon: string;
  color: string;
  matches: (app: string) => boolean;
  postUrl: (p: { txid: string; threadId: string | null }) => string | null;
  homePayTo?: string;
};

export const SOURCE_REGISTRY: Record<Source, SourceInfo> = {
  bchat: {
    id: 'bchat',
    label: 'bChatX',
    icon: '/feed-sources/bchat.png',
    color: '#FFD24D',
    matches: (a) => BCHAT_APPS.includes(a),
    postUrl: () => null,
  },
  treechat: {
    id: 'treechat',
    label: 'Treechat',
    icon: '/feed-sources/treechat.png',
    color: '#8D7FE3',
    matches: (a) => a === 'treechat' || a.startsWith('treechat_'),
    postUrl: (p) => (p.threadId ? `https://app.treechat.com/p/${p.threadId}` : null),
  },
  twetch: {
    id: 'twetch',
    label: 'Twetch',
    icon: '/feed-sources/twetch.png',
    color: '#F44B4B',
    matches: (a) => a === 'twetch',
    postUrl: (p) => `https://twetch.com/t/${p.txid}`,
  },
  peck: {
    id: 'peck',
    label: 'Peck',
    icon: '/feed-sources/peck.png',
    color: '#E8A33D',
    matches: (a) => a === 'peck.to' || a.startsWith('peck.'),
    postUrl: (p) => `https://peck.to/tx/${p.txid}`,
  },
  fwetch: {
    id: 'fwetch',
    label: 'Fwetch',
    icon: '/feed-sources/fwetch.png',
    color: '#F0B81A',
    matches: (a) => a === 'fwetch',
    postUrl: (p) => `https://fwetch.lol/#/post/${p.txid}`,
  },
  hodlocker: {
    id: 'hodlocker',
    label: 'Hodlocker',
    icon: '/feed-sources/hodlocker.png',
    color: '#F7931A',
    matches: (a) => a === 'hodlocker.com' || a === 'hodlocker',
    postUrl: () => null,
  },
  relayx: {
    id: 'relayx',
    label: 'RelayX',
    icon: '/feed-sources/relayx.png',
    color: '#3D7BF7',
    matches: (a) => a === 'relayclub',
    postUrl: () => null,
  },
  bmovies: {
    id: 'bmovies',
    label: 'bMovies.app',
    icon: '/feed-sources/other.png',
    color: '#7ad0ff',
    matches: () => false,
    postUrl: (p) => bmoviesClipUrl(p.txid),
  },
  b0x: {
    id: 'b0x',
    label: 'b0-x.com',
    icon: '/feed-sources/other.png',
    color: '#f5f5f5',
    matches: () => false,
    postUrl: (p) => b0xPostUrl(p.txid),
  },
  b3d: {
    id: 'b3d',
    label: '1sat.market',
    icon: '/feed-sources/other.png',
    color: '#9be7c4',
    matches: () => false,
    postUrl: (p) => b3dPostUrl(p.txid),
  },
  bradio: {
    id: 'bradio',
    label: 'bRadio',
    icon: '/feed-sources/other.png',
    color: '#F76B15',
    matches: () => false,
    postUrl: (p) => bradioPostUrl(p.txid),
  },
  coingeek: {
    id: 'coingeek',
    label: 'CoinGeek',
    icon: '/feed-sources/coingeek.png',
    color: '#F5A623',
    matches: () => false,
    postUrl: (p) => coingeekPostUrl(p.txid),
  },
  other: {
    id: 'other',
    label: 'Other',
    icon: '/feed-sources/other.png',
    color: '#8a8f98',
    matches: () => true,
    postUrl: () => null,
  },
};

const ORDER: Source[] = ['bchat', 'treechat', 'twetch', 'peck', 'fwetch', 'hodlocker', 'relayx', 'other'];

export const SOURCES: { id: Source | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  ...ORDER.filter((id) => id !== 'other').map((id) => ({ id, label: SOURCE_REGISTRY[id].label })),
  { id: 'coingeek', label: SOURCE_REGISTRY.coingeek.label },
  { id: 'other', label: SOURCE_REGISTRY.other.label },
];

const APP_LABELS: Record<string, string> = {
  '1satsocial': '1satsocial',
  '1sat.social': '1satsocial',
  bsocial: 'bSocial',
  'bmovies.app': 'bMovies.app',
  x: 'X',
  youtube: 'YouTube',
};

export function sourceOf(app: string): Source {
  const a = app.trim().toLowerCase();
  return ORDER.find((id) => id !== 'other' && SOURCE_REGISTRY[id].matches(a)) ?? 'other';
}

export const sourceLabel = (app: string): string => {
  const a = app.trim();
  const s = sourceOf(a);
  if (s !== 'other') return SOURCE_REGISTRY[s].label;
  return APP_LABELS[a.toLowerCase()] ?? (a.slice(0, 24) || 'Other');
};

export function sourceUrl(p: { source: Source; threadId: string | null; txid: string }): string | null {
  return SOURCE_REGISTRY[p.source].postUrl(p);
}
