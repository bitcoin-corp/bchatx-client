import { OP, P2PKH, Script, Utils, type Transaction } from '@bsv/sdk';
import { decodeScript, isTxid, MAP_PREFIX } from './script';
import { FEED_APP, SOURCE_REGISTRY, type Source } from './sources';

export const TIP_MIN_SATS = 546;
export const TIP_MAX_SATS = 100_000_000;
export const PAID_LIKE_DEFAULT_SATS = 1_000;
export const TIP_PRESETS_USD = [0.05, 0.25, 1] as const;

export const TREECHAT_RELAY_ADDRESSES: readonly string[] = [
    '14aqJ2hMtENYJVCJaekcrqi12fiZJzoWGK',
    '14A3GLQM96fymAvCrgMH4v3kY3WhjC184x',
];

export const TREECHAT_UNPAYABLE =
    'Treechat signs every post with one shared key, so a tip would go to Treechat, not the author.';

export const CLIENT_FEE_MAX_PCT = 5;
export const CLIENT_FEE_MAX_SATS = 10_000;

export const BCHAT_CLIENT_FEE: { pct: number; address: string } = { pct: 0, address: '' };

export const HOME_SHARE_MAX_PCT = 5;
export const HOME_SHARE_MAX_SATS = 10_000;
export const BCHAT_HOME_SHARE_PCT = 5;
export const homeShareAllowed = (home: number, amount: number): boolean =>
    Number.isSafeInteger(home) && home >= 1 && home <= HOME_SHARE_MAX_SATS && home * 100 <= amount * HOME_SHARE_MAX_PCT;
export type HomeShare = { address: string; satoshis: number; app: string };
export function homePayToOf(source: Source): string | null {
    if (source === 'bchat' || source === 'other') return null;
    const a = SOURCE_REGISTRY[source]?.homePayTo;
    return a && isP2pkhAddress(a) ? a : null;
}
export function homeShareFor(source: Source, amount: number, homeTo: string | null = homePayToOf(source), pct = BCHAT_HOME_SHARE_PCT): HomeShare | null {
    if (source === 'bchat' || !homeTo || !isP2pkhAddress(homeTo) || !(pct > 0)) return null;
    const sats = Math.min(Math.floor((amount * Math.min(pct, HOME_SHARE_MAX_PCT)) / 100), HOME_SHARE_MAX_SATS);
    return sats >= 1 ? { address: homeTo, satoshis: sats, app: SOURCE_REGISTRY[source].label } : null;
}

export const clientFeeAllowed = (fee: number, amount: number): boolean =>
    Number.isSafeInteger(fee) && fee >= 1 && fee <= CLIENT_FEE_MAX_SATS && fee * 100 <= amount * CLIENT_FEE_MAX_PCT;

export type ClientFee = { address: string; satoshis: number };

export function clientFeeFor(amount: number, policy: { pct: number; address: string } = BCHAT_CLIENT_FEE): ClientFee | null {
    if (!policy.pct || !policy.address || !isP2pkhAddress(policy.address)) return null;
    const pct = Math.min(policy.pct, CLIENT_FEE_MAX_PCT);
    const sats = Math.min(Math.floor((amount * pct) / 100), CLIENT_FEE_MAX_SATS);
    return sats >= 1 ? { address: policy.address, satoshis: sats } : null;
}

export type PayKind = 'tip' | 'like';
export type PayTo = { ok: true; address: string } | { ok: false; reason: string };

export function isP2pkhAddress(a: unknown): a is string {
    if (typeof a !== 'string' || !/^1[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a)) return false;
    try {
        const { prefix, data } = Utils.fromBase58Check(a);
        return (prefix as number[]).length === 1 && (prefix as number[])[0] === 0 && (data as number[]).length === 20;
    } catch { return false; }
}

export function payDestination(post: { source: Source; author: { address: string } }): PayTo {
    if (post.source === 'treechat') return { ok: false, reason: TREECHAT_UNPAYABLE };
    const a = post.author.address;
    if (TREECHAT_RELAY_ADDRESSES.includes(a)) return { ok: false, reason: TREECHAT_UNPAYABLE };
    if (!isP2pkhAddress(a)) return { ok: false, reason: 'This post has no payable author address.' };
    return { ok: true, address: a };
}

export function validateAmount(sats: unknown): string | null {
    if (typeof sats !== 'number' || !Number.isSafeInteger(sats)) return 'Enter a whole number of sats.';
    if (sats < TIP_MIN_SATS) return `The smallest payment is ${TIP_MIN_SATS} sats.`;
    if (sats > TIP_MAX_SATS) return 'That is more than one tip can send.';
    return null;
}

const pushStr = (s: Script, v: string) => s.writeBin(Utils.toArray(v, 'utf8'));

export function buildPayScript(
    kind: PayKind, txid: string, sats: number, app = FEED_APP, fee: ClientFee | null = null,
    home: { address: string; satoshis: number } | null = null,
): Script {
    if (!isTxid(txid)) throw new Error('That post id is not valid.');
    const bad = validateAmount(sats);
    if (bad) throw new Error(bad);
    if (fee && (!clientFeeAllowed(fee.satoshis, sats) || !isP2pkhAddress(fee.address))) throw new Error('That app fee is over the allowed cap.');
    if (home && (!homeShareAllowed(home.satoshis, sats) || !isP2pkhAddress(home.address))) throw new Error('That home app share is over the allowed cap.');
    if (home && fee && home.address === fee.address) throw new Error('The home app share and the app fee cannot share an address.');
    const kv: [string, string][] = [
        ['app', app], ['type', kind], ['v', '2'], ['context', 'tx'], ['tx', txid.toLowerCase()], ['amount', String(sats)],
    ];
    if (kind === 'like') kv.push(['paid', '1']);
    if (fee) kv.push(['fee', String(fee.satoshis)], ['feeTo', fee.address]);
    if (home) kv.push(['home', String(home.satoshis)], ['homeTo', home.address]);
    const s = new Script().writeOpCode(OP.OP_FALSE).writeOpCode(OP.OP_RETURN);
    pushStr(s, MAP_PREFIX);
    pushStr(s, 'SET');
    for (const [k, v] of kv) { pushStr(s, k); pushStr(s, v); }
    return s;
}

type HomeOut = { address: string; satoshis: number } | null;
export const buildTipScript = (txid: string, sats: number, app = FEED_APP, fee: ClientFee | null = null, home: HomeOut = null) => buildPayScript('tip', txid, sats, app, fee, home);
export const buildPaidLikeScript = (txid: string, sats: number, app = FEED_APP, fee: ClientFee | null = null, home: HomeOut = null) => buildPayScript('like', txid, sats, app, fee, home);

type PayOutput = { address: string; satoshis: number; lockingScript: Script };
export type PayPlan = { script: Script; payment: PayOutput & { fee?: PayOutput; home?: PayOutput & { app: string } } };

export function planPayment(
    kind: PayKind,
    post: { txid: string; source: Source; author: { address: string } },
    sats: number,
    policy: { pct: number; address: string } = BCHAT_CLIENT_FEE,
    opts: { homeTo?: string | null } = {},
): PayPlan {
    const to = payDestination(post);
    if (!to.ok) throw new Error(to.reason);
    const fee = clientFeeFor(sats, policy);
    if (fee && fee.address === to.address) throw new Error('The app fee cannot go to the author.');
    let home = homeShareFor(post.source, sats, opts.homeTo === undefined ? homePayToOf(post.source) : opts.homeTo);
    if (home && (home.address === to.address || home.address === fee?.address)) home = null;
    const script = buildPayScript(kind, post.txid, sats, FEED_APP, fee, home);
    return {
        script,
        payment: {
            address: to.address, satoshis: sats, lockingScript: new P2PKH().lock(to.address),
            ...(fee ? { fee: { ...fee, lockingScript: new P2PKH().lock(fee.address) } } : {}),
            ...(home ? { home: { ...home, lockingScript: new P2PKH().lock(home.address) } } : {}),
        },
    };
}

export type ParsedPayment = {
    kind: PayKind;
    target: string;
    amount: number;
    payTo: string | null;
    valid: boolean;
    from: string | null;
    fee: number;
    feeTo: string | null;
    feeValid: boolean;
    home: number;
    homeTo: string | null;
    homeValid: boolean;
};

const P2PKH_RE = /^76a914([0-9a-f]{40})88ac$/;

export function parsePayment(tx: Pick<Transaction, 'outputs'>): ParsedPayment | null {
    for (let k = 0; k < tx.outputs.length; k++) {
        const script = tx.outputs[k].lockingScript;
        if (!script.chunks.some((c) => c.op === OP.OP_RETURN)) continue;
        const d = decodeScript(script);
        if (!d || !d.MAP.app) continue;
        const m = d.MAP;
        const kind: PayKind | null = m.type === 'tip' ? 'tip' : m.type === 'like' && m.paid === '1' ? 'like' : null;
        if (!kind) return null;
        const target = isTxid(m.tx) ? m.tx.toLowerCase() : null;
        if (!target || !/^[1-9]\d*$/.test(m.amount ?? '')) return null;
        const amount = Number(m.amount);
        const next = tx.outputs[k + 1];
        const pkh = next ? P2PKH_RE.exec(next.lockingScript.toHex()) : null;
        const payTo = pkh ? Utils.toBase58Check(Utils.toArray(pkh[1], 'hex'), [0]) : null;
        const valid = !!payTo && Number.isSafeInteger(amount) && amount >= TIP_MIN_SATS && next!.satoshis === amount;
        const fee = /^[1-9]\d*$/.test(m.fee ?? '') ? Number(m.fee) : 0;
        const feeTo = fee ? (m.feeTo ?? '').trim() || null : null;
        let feeValid = true;
        if (fee) {
            const fo = tx.outputs[k + 2];
            const fpkh = fo ? P2PKH_RE.exec(fo.lockingScript.toHex()) : null;
            const fto = fpkh ? Utils.toBase58Check(Utils.toArray(fpkh[1], 'hex'), [0]) : null;
            feeValid = !!feeTo && fto === feeTo && fo!.satoshis === fee && clientFeeAllowed(fee, amount) && feeTo !== payTo;
        }
        const home = /^[1-9]\d*$/.test(m.home ?? '') ? Number(m.home) : 0;
        const homeTo = home ? (m.homeTo ?? '').trim() || null : null;
        let homeValid = true;
        if (home) {
            const ho = tx.outputs[k + 2 + (fee ? 1 : 0)];
            const hpkh = ho ? P2PKH_RE.exec(ho.lockingScript.toHex()) : null;
            const hto = hpkh ? Utils.toBase58Check(Utils.toArray(hpkh[1], 'hex'), [0]) : null;
            homeValid = !!homeTo && hto === homeTo && ho!.satoshis === home && homeShareAllowed(home, amount)
                && homeTo !== payTo && homeTo !== feeTo;
        }
        return { kind, target, amount, payTo, valid, from: d.aip?.address ?? null, fee, feeTo, feeValid, home, homeTo, homeValid };
    }
    return null;
}

export function tipTotals(payments: ParsedPayment[], authorOf: (txid: string) => string | null): Map<string, { sats: number; count: number }> {
    const out = new Map<string, { sats: number; count: number }>();
    for (const p of payments) {
        const author = authorOf(p.target);
        if (!p.valid || !author || p.payTo !== author || TREECHAT_RELAY_ADDRESSES.includes(author)) continue;
        const t = out.get(p.target) ?? { sats: 0, count: 0 };
        t.sats += p.amount;
        t.count += 1;
        out.set(p.target, t);
    }
    return out;
}

export function usdToSats(usd: number, rate: number | null): number | null {
    if (!rate || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(usd) || usd <= 0) return null;
    const sats = Math.ceil(Math.round((usd / rate) * 1e8 * 1e6) / 1e6);
    return Number.isSafeInteger(sats) ? sats : null;
}

export const fmtSats = (sats: number) => `${Math.round(sats).toLocaleString('en-US')} sats`;

export function fmtMoney(sats: number, rate: number | null): string {
    if (!rate || !Number.isFinite(rate) || rate <= 0) return fmtSats(sats);
    const usd = (sats / 1e8) * rate;
    if (usd > 0 && usd < 0.01) return `$${Number(usd.toPrecision(1)).toFixed(Math.max(2, -Math.floor(Math.log10(usd))))}`;
    return `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const tipPresetSats = (rate: number | null): number[] =>
    TIP_PRESETS_USD.map((u, i) => Math.max(TIP_MIN_SATS, usdToSats(u, rate) ?? [1_000, 5_000, 20_000][i]));
