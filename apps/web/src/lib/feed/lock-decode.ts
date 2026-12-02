import { Lock } from '@1sat/templates';
import { Transaction } from '@bsv/sdk';
import type { PostLock } from './locks';

export function decodeLockTx(rawHex: string, postTxid: string): PostLock | null {
  let tx: Transaction;
  try {
    tx = Transaction.fromHex(rawHex);
  } catch {
    return null;
  }
  for (const out of tx.outputs) {
    const d = Lock.decode(out.lockingScript);
    if (d && (out.satoshis ?? 0) > 0)
      return { lockTxid: tx.id('hex'), postTxid, satoshis: out.satoshis ?? 0, until: d.until, address: d.address };
  }
  return null;
}

