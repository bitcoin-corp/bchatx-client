import { OP, Transaction } from '@bsv/sdk';
import { decodeScript, isBoardSlug, isTxid, postTextOf, verifyAip } from './script';
import { FEED_APP } from './sources';
import { parsePayment } from './tip';
import { parseBoost } from './boost';

export const MAX_RAW_TX_BYTES = 12_000_000;
export const MAX_BODY_TX_BYTES = 2_000_000;
export type FeedKind = 'post' | 'reply' | 'like' | 'unlike' | 'tip' | 'boost' | 'hide' | 'unhide';

export type FeedTxCheck =
    | {
        ok: true; txid: string; kind: FeedKind; address: string; target: string | null;  chars: number;
        board: string | null;
    }
    | { ok: false; error: string };

export function checkFeedTx(rawTx: unknown, txid: unknown): FeedTxCheck {
    if (typeof rawTx !== 'string' || !/^[0-9a-f]+$/i.test(rawTx) || rawTx.length % 2) return { ok: false, error: 'rawTx must be hex' };
    if (rawTx.length / 2 > MAX_RAW_TX_BYTES) return { ok: false, error: 'Transaction too large' };
    let tx: Transaction;
    try { tx = Transaction.fromHex(rawTx); } catch { return { ok: false, error: 'Not a transaction' }; }
    const id = tx.id('hex') as string;
    if (txid != null && (typeof txid !== 'string' || !isTxid(txid) || txid.toLowerCase() !== id)) {
        return { ok: false, error: 'txid does not match the transaction' };
    }
    const actions = tx.outputs
        .filter((o) => o.lockingScript.chunks.some((c) => c.op === OP.OP_RETURN))
        .map((o) => ({ script: o.lockingScript, d: decodeScript(o.lockingScript) }))
        .filter((x) => x.d && x.d.MAP.app === FEED_APP);
    if (actions.length !== 1) return { ok: false, error: 'Expected exactly one bChat feed action' };
    const { script, d } = actions[0];
    const type = d!.MAP.type;
    if (!['post', 'like', 'unlike', 'tip', 'boost', 'hide', 'unhide'].includes(type)) return { ok: false, error: `Unsupported action: ${type || 'none'}` };
    if (!d!.aip || !verifyAip(script)) return { ok: false, error: 'The AIP signature does not verify' };
    let kind = type as FeedKind;
    let target: string | null = null;
    if (type === 'post') {
        if (d!.MAP.context === 'tx' && isTxid(d!.MAP.tx)) { kind = 'reply'; target = d!.MAP.tx.toLowerCase(); }
        else if (d!.MAP.context === 'url' && d!.MAP.url) { kind = 'reply'; target = d!.MAP.url.slice(0, 500); }
    } else {
        if (!isTxid(d!.MAP.tx)) return { ok: false, error: `A ${type} must name a post` };
        if (type === 'tip' || d!.MAP.paid === '1') {
            const pay = parsePayment(tx);
            if (!pay?.valid) return { ok: false, error: 'The payment output does not match the amount' };
        }
        if (type === 'boost' && !parseBoost(tx)?.valid) return { ok: false, error: 'The boost outputs do not match the amounts' };
        target = d!.MAP.tx.toLowerCase();
    }
    const chars = type === 'post' ? postTextOf(d!).length : 0;
    const board = type === 'post' && isBoardSlug(d!.MAP.board) ? d!.MAP.board : null;
    return { ok: true, txid: id, kind, address: d!.aip.address, target, chars, board };
}
