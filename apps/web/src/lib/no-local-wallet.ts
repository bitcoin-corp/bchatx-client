import type { PrivateKey } from '@bsv/sdk';

/**
 * This client never holds a private key. The hosted bChatX app once kept an in-browser wallet
 * (a key in this origin's storage); the open client signs only through a BRC-100 wallet such as
 * bWalletX (extension or phone). These stubs keep the publish code's "local wallet" branch inert.
 */
export interface WalletKey { wif: string; address: string; privateKey: PrivateKey }

export function getExistingWallet(): WalletKey | null {
    return null;
}

export async function buildSendToScriptFromWallet(
    _lockingScriptHex: string,
    _amountSats: number,
    _extra: { lockingScriptHex: string; satoshis: number; label?: string }[] = [],
    _opts: { purpose?: string; label?: string } = {},
): Promise<{ rawHex: string; txid: string }> {
    throw new Error('This client has no built-in wallet. Connect bWalletX (or another BRC-100 wallet) to post or pay.');
}
