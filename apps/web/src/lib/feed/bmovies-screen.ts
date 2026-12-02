export const BLOCKED_HANDLES: ReadonlySet<string> = new Set<string>([]);
export const BLOCKED_TWEET_IDS: ReadonlySet<string> = new Set<string>([]);

const WORD_TERMS = [
    'nsfw', 'sfw', 'nude', 'nudes', 'nudity', 'naked', 'topless', 'nsfl',
    'sex', 'sexy', 'sexual', 'sexualized', 'sexualised', 'suggestive', 'erotic', 'erotica', 'porn', 'porno',
    'lewd', 'hentai', 'ecchi', 'ahegao', 'oppai', 'boobs', 'busty', 'thicc',
    'r18', 'r-18', 'r18g', 'xxx', 'onlyfans', 'fansly', 'fanvue',
    'bikini', 'bikinis', 'lingerie', 'underwear', 'panties', 'swimsuit', 'fetish', 'bdsm',
];
const WORD_RE = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(?:${WORD_TERMS.join('|')})(?=$|[^\\p{L}\\p{N}])`, 'u',
);
const AGE_RE = /(?:^|[^\d])(?:18\s*\+|\+\s*18(?!\d)|18禁)/u;

const CJK_TERMS = [
    'はだか', 'ハダカ', '裸', 'ヌード', 'えっち', 'エッチ', 'エロ', 'えろ', 'セクシー', '下着', '水着', 'ランジェリー',
    'おっぱい', 'パンチラ', '成人向け', '全年齢', 'センシティブ',
    '色情', '裸体', '性感', '情色', '成人', '涩图', '瑟图', '内衣', '泳装', '比基尼',
    '야한', '노출', '섹시', '누드', '야동', '성인', '비키니', '속옷', '수영복',
];

const norm = (s: string) => s.normalize('NFKC').toLowerCase();

export function hasRiskTerm(text: string): boolean {
    const t = norm(text);
    if (!t) return false;
    return WORD_RE.test(t) || AGE_RE.test(t) || CJK_TERMS.some((w) => t.includes(norm(w)));
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function tweetIdFromUrl(url: string): string | null {
    return /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/]+\/status\/(\d{5,25})/i.exec(url)?.[1] ?? null;
}

const tweetIdOfItemId = (id: string): string | null => /^(?:tweet|convert)-(\d{10,20})(?:-|$)/.exec(id)?.[1] ?? null;

export type ScreenInput = { id?: unknown; offerId?: unknown; title?: unknown; blurb?: unknown; text?: unknown; handle?: unknown; tweetUrl?: unknown };

export function bmoviesItemAllowed(item: ScreenInput): boolean {
    const handle = str(item.handle).replace(/^@/, '').toLowerCase();
    if (handle && BLOCKED_HANDLES.has(handle)) return false;
    const ids = [tweetIdFromUrl(str(item.tweetUrl)), tweetIdOfItemId(str(item.offerId)), tweetIdOfItemId(str(item.id))];
    if (ids.some((id) => id && BLOCKED_TWEET_IDS.has(id))) return false;
    return !hasRiskTerm([item.title, item.blurb, item.text].map(str).join('\n'));
}

export function bmoviesPostAllowed(p: { txid: string; text: string; credit?: { profileUrl: string; originalUrl: string } }): boolean {
    if (!p.txid.startsWith('bmovies:')) return true;
    return bmoviesItemAllowed({
        id: p.txid.slice('bmovies:'.length), text: p.text,
        handle: p.credit ? p.credit.profileUrl.split('/').pop() : null, tweetUrl: p.credit?.originalUrl,
    });
}
