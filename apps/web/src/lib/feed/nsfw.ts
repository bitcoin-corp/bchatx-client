import { mediaSafety } from './media';
import type { FeedPost } from './post';

export const NSFW_KEYWORDS: readonly string[] = ["nsfw", "xxx", "porn", "porno", "pornographic", "pornography", "nude", "nudes", "nudity", "naked", "onlyfans", "fansly", "hentai", "ecchi", "sex", "sexy", "sexual", "erotic", "erotica", "adult", "18+", "r18", "r-18", "lewd", "fetish", "bdsm", "milf", "boobs", "tits", "titties", "pussy", "cock", "dick", "penis", "vagina", "camgirl", "stripper", "striptease", "topless", "playboy", "cherryx"];
export const NSFW_SUBSTRINGS: readonly string[] = ["nsfw", "porn", "hentai", "onlyfans", "xxx"];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RE = new RegExp(
    [...NSFW_KEYWORDS.map((k) => `(?<![a-z0-9])${esc(k)}(?![a-z0-9])`), ...NSFW_SUBSTRINGS.map(esc)].join('|'),
    'i',
);

export const matchesNsfw = (text: string | null | undefined): boolean => !!text && RE.test(text);

export function isSensitivePost(p: Pick<FeedPost, 'text' | 'media' | 'links'>, blockedIds: ReadonlySet<string> = new Set()): boolean {
    if (!p.media.length) return false;
    const { ids, texts } = mediaSafety(p.media, p.links);
    if (ids.some((id) => blockedIds.has(id.toLowerCase()))) return true;
    return matchesNsfw(p.text) || texts.some(matchesNsfw);
}
