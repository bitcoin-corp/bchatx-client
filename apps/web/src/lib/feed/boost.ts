import { OP, P2PKH, Script, Utils, type Transaction } from '@bsv/sdk';
import { decodeScript, isTxid, MAP_PREFIX } from './script';
import { FEED_APP, type Source } from './sources';
import { isP2pkhAddress, payDestination, TIP_MAX_SATS, TREECHAT_RELAY_ADDRESSES } from './tip';

export const BOOST_HOUSE_PCT = 10;
export const BOOST_AUTHOR_PCT = 30;
export const BOOST_MIN_SATS = 100;
export const BOOST_MAX_SATS = TIP_MAX_SATS;

export const BOOST_SLIDER_MIN_USD = 0.001;
export const BOOST_SLIDER_MAX_USD = 100;
export const sliderToUsd = (t: number): number => {
    const c = Math.min(1, Math.max(0, t));
    return BOOST_SLIDER_MIN_USD * Math.pow(BOOST_SLIDER_MAX_USD / BOOST_SLIDER_MIN_USD, c);
};
export const usdToSlider = (usd: number): number => {
    if (!(usd > 0)) return 0;
    const t = Math.log(usd / BOOST_SLIDER_MIN_USD) / Math.log(BOOST_SLIDER_MAX_USD / BOOST_SLIDER_MIN_USD);
    return Math.min(1, Math.max(0, t));
};
export const tidyUsd = (usd: number): number => Number(usd.toPrecision(usd < 0.01 ? 2 : 3));

export function boostEnabled(env: string | undefined = process.env.NEXT_PUBLIC_BCHATX_BOOST, store = false): boolean {
    if (store) return false;
    return (env ?? '').trim().toLowerCase() !== 'off';
}
export const boostHouseAddress = (): string => {
    const a = (process.env.NEXT_PUBLIC_BCHATX_REVENUE_ADDRESS || '').trim();
    return isP2pkhAddress(a) ? a : '';
};

export type BoostSplit = { amount: number; house: number; author: number; readers: number };

export function boostSplit(amount: number, ownPost: boolean): BoostSplit {
    const house = Math.max(1, Math.floor((amount * BOOST_HOUSE_PCT) / 100));
    const author = ownPost ? 0 : Math.max(1, Math.floor((amount * BOOST_AUTHOR_PCT) / 100));
    return { amount, house, author, readers: amount - house - author };
}

export function validateBoostAmount(sats: unknown): string | null {
    if (typeof sats !== 'number' || !Number.isSafeInteger(sats)) return 'Enter an amount.';
    if (sats < BOOST_MIN_SATS) return `The smallest boost is ${BOOST_MIN_SATS} sats.`;
    if (sats > BOOST_MAX_SATS) return 'That is more than one boost can send.';
    return null;
}

const pushStr = (s: Script, v: string) => s.writeBin(Utils.toArray(v, 'utf8'));

export function buildBoostScript(txid: string, split: BoostSplit, houseTo: string, authorTo: string | null, app = FEED_APP): Script {
    if (!isTxid(txid)) throw new Error('That post id is not valid.');
    const bad = validateBoostAmount(split.amount);
    if (bad) throw new Error(bad);
    if (!isP2pkhAddress(houseTo)) throw new Error('Boosts are not set up yet (no bChatX address).');
    if (split.house < 1 || split.readers < 0 || split.house + split.author + split.readers !== split.amount) throw new Error('That boost does not add up.');
    if (split.author > 0 && (!authorTo || !isP2pkhAddress(authorTo) || authorTo === houseTo)) throw new Error('This post has no payable author address.');
    const kv: [string, string][] = [
        ['app', app], ['type', 'boost'], ['v', '2'], ['context', 'tx'], ['tx', txid.toLowerCase()], ['amount', String(split.amount)],
        ['house', String(split.house)], ['houseTo', houseTo],
    ];
    if (split.author > 0) kv.push(['author', String(split.author)], ['authorTo', authorTo!]);
    kv.push(['readers', String(split.readers)]);
    const s = new Script().writeOpCode(OP.OP_FALSE).writeOpCode(OP.OP_RETURN);
    pushStr(s, MAP_PREFIX);
    pushStr(s, 'SET');
    for (const [k, v] of kv) { pushStr(s, k); pushStr(s, v); }
    return s;
}

type Out = { address: string; satoshis: number; lockingScript: Script };
export type BoostPlan = {
    script: Script;
    split: BoostSplit;
    payment: Out & { label: string; extra?: (Out & { label: string })[] };
};

export function planBoost(
    post: { txid: string; source: Source; author: { address: string } },
    amount: number,
    houseTo: string,
    me: string | null = null,
): BoostPlan {
    const to = payDestination(post);
    const ownPost = !!me && to.ok && to.address === me;
    const split = boostSplit(amount, ownPost || !to.ok);
    const authorTo = split.author > 0 && to.ok ? to.address : null;
    const script = buildBoostScript(post.txid, split, houseTo, authorTo);
    return {
        script,
        split,
        payment: {
            address: houseTo, satoshis: split.house, lockingScript: new P2PKH().lock(houseTo), label: 'bChatX share of boost',
            ...(authorTo ? { extra: [{ address: authorTo, satoshis: split.author, lockingScript: new P2PKH().lock(authorTo), label: `Author share ${authorTo}` }] } : {}),
        },
    };
}

export type ParsedBoost = {
    target: string;
    amount: number;
    house: number;
    houseTo: string | null;
    author: number;
    authorTo: string | null;
    readers: number;
    from: string | null;
    valid: boolean;
    paid: number;
};

const P2PKH_RE = /^76a914([0-9a-f]{40})88ac$/;
const nat = (v: string | undefined): number | null => (/^(0|[1-9]\d*)$/.test(v ?? '') ? Number(v) : null);
function p2pkhAt(tx: Pick<Transaction, 'outputs'>, i: number): { address: string; satoshis: number } | null {
    const o = tx.outputs[i];
    const m = o ? P2PKH_RE.exec(o.lockingScript.toHex()) : null;
    return m ? { address: Utils.toBase58Check(Utils.toArray(m[1], 'hex'), [0]), satoshis: o!.satoshis ?? 0 } : null;
}

export function parseBoost(tx: Pick<Transaction, 'outputs'>): ParsedBoost | null {
    for (let k = 0; k < tx.outputs.length; k++) {
        const script = tx.outputs[k].lockingScript;
        if (!script.chunks.some((c) => c.op === OP.OP_RETURN)) continue;
        const d = decodeScript(script);
        if (!d || !d.MAP.app) continue;
        const m = d.MAP;
        if (m.type !== 'boost') return null;
        const target = isTxid(m.tx) ? m.tx.toLowerCase() : null;
        const amount = nat(m.amount), house = nat(m.house), readers = nat(m.readers) ?? 0;
        const author = nat(m.author) ?? 0;
        if (!target || !amount || house === null) return null;
        if (![amount, house, author, readers].every(Number.isSafeInteger)) return null;
        const houseTo = (m.houseTo ?? '').trim() || null;
        const authorTo = author ? (m.authorTo ?? '').trim() || null : null;
        const from = d.aip?.address ?? null;
        const ho = p2pkhAt(tx, k + 1);
        const ao = author ? p2pkhAt(tx, k + 2) : null;
        const valid = Number.isSafeInteger(amount) && amount >= BOOST_MIN_SATS && amount <= BOOST_MAX_SATS
            && house >= 1 && house + author + readers === amount
            && !!houseTo && ho?.address === houseTo && ho.satoshis === house
            && (!author || (!!authorTo && authorTo !== houseTo && ao?.address === authorTo && ao.satoshis === author));
        const paid = !valid ? 0 : house + (author && authorTo !== from ? author : 0);
        return { target, amount, house, houseTo, author, authorTo, readers, from, valid, paid };
    }
    return null;
}

export const boostCounts = (b: ParsedBoost, houseAddress: string): boolean => b.valid && !!houseAddress && b.houseTo === houseAddress;

export function boostAuthorOf(target: Pick<Transaction, 'outputs'>): string | null {
    for (const o of target.outputs) {
        if (!o.lockingScript.chunks.some((c) => c.op === OP.OP_RETURN)) continue;
        const a = decodeScript(o.lockingScript)?.aip?.address;
        if (a) return isP2pkhAddress(a) && !TREECHAT_RELAY_ADDRESSES.includes(a) ? a : null;
    }
    return null;
}

export function checkBoostPays(b: ParsedBoost | null, houseTo: string, authorTo: string | null): string | null {
    if (!b || !b.valid) return 'The boost outputs do not match the amounts.';
    if (!houseTo || b.houseTo !== houseTo) return 'The boost does not pay bChatX.';
    if (!b.from) return 'The boost is not signed.';
    const noAuthor = !authorTo || authorTo === b.from;
    const want = boostSplit(b.amount, noAuthor);
    if (b.house !== want.house || b.author !== want.author || b.readers !== want.readers) return 'The boost split is not the standard split.';
    if (want.author > 0 && b.authorTo !== authorTo) return "The author's share does not go to the post's author.";
    if (b.authorTo && b.authorTo === b.from) return 'A boost cannot pay the booster.';
    return null;
}

export type BoostTotal = { sats: number; count: number; lastAt: number };

export function boostTotals(rows: { target: string; paid: number; at: number }[]): Map<string, BoostTotal> {
    const out = new Map<string, BoostTotal>();
    for (const r of rows) {
        if (!(r.paid > 0) || !isTxid(r.target)) continue;
        const t = out.get(r.target) ?? { sats: 0, count: 0, lastAt: 0 };
        t.sats += r.paid; t.count += 1; t.lastAt = Math.max(t.lastAt, r.at);
        out.set(r.target, t);
    }
    return out;
}

export const BOOST_WEIGHT = 0.5;
export const BOOST_CAP = 3;
export const BOOST_HALF_LIFE_H = 24;
export const FRESH_PER_H = 1 / 6;

export function boostTerm(b: BoostTotal | undefined, now: number): number {
    if (!b || !(b.sats > 0)) return 0;
    const ageH = Math.max(0, (now - b.lastAt) / 3_600_000);
    const raw = Math.min(BOOST_CAP, BOOST_WEIGHT * Math.log10(1 + b.sats / 1000));
    return raw * Math.pow(0.5, ageH / BOOST_HALF_LIFE_H);
}

export function qualityTerm(p: { likes: number; replies: number; tipped?: number; at: number }, now: number): number {
    const ageH = Math.max(0, (now - p.at) / 3_600_000);
    return Math.log1p(Math.max(0, p.likes)) + 1.5 * Math.log1p(Math.max(0, p.replies))
        + 0.5 * Math.log10(1 + Math.max(0, p.tipped ?? 0) / 1000) - ageH * FRESH_PER_H;
}

export const rankScore = (p: { txid: string; likes: number; replies: number; tipped?: number; at: number }, boosts: ReadonlyMap<string, BoostTotal>, now: number): number =>
    qualityTerm(p, now) + boostTerm(boosts.get(p.txid.toLowerCase()), now);

export function rankWithBoosts<P extends { txid: string; likes: number; replies: number; tipped?: number; at: number }>(posts: P[], boosts: ReadonlyMap<string, BoostTotal>, now: number): P[] {
    return posts.map((p) => ({ p, s: rankScore(p, boosts, now) }))
        .sort((a, b) => b.s - a.s || b.p.at - a.p.at)
        .map((x) => x.p);
}

export function withoutBoosted<P extends { txid: string }>(posts: P[], boosts: ReadonlyMap<string, BoostTotal>, hide: boolean): P[] {
    return hide ? posts.filter((p) => !(boosts.get(p.txid.toLowerCase())?.sats ?? 0)) : posts;
}

export function inStoreShell(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        if (new URLSearchParams(window.location.search).get('store') === '1') sessionStorage.setItem('bchatx.store', '1');
        return sessionStorage.getItem('bchatx.store') === '1';
    } catch { return false; }
}
export const boostAvailable = (): boolean => boostEnabled(process.env.NEXT_PUBLIC_BCHATX_BOOST, inStoreShell()) && !!boostHouseAddress();
