import type { Brc100Substrate } from '@/lib/brc100-doors';

function noWalletMessage(substrate: Brc100Substrate): string {
    if (substrate === 'json-api') {
        return 'Metanet Desktop did not answer on this machine. Open it (it serves '
            + 'localhost:3321), unlock it, then press this again.';
    }
    if (substrate === 'window.CWI') {
        return 'No browser wallet answered. If Yours is installed, unlock it and reload.';
    }
    return 'No BSV wallet answered. Open Metanet Desktop, or unlock your browser wallet, then '
        + 'press this again.';
}

export interface Brc100Signer {
    address: string;
    pubkey: string;
    sign: (message: string) => Promise<{ address: string; pubkey: string; signature: string }>;
}

export function isBrc100Available(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return typeof (window as unknown as { CWI?: unknown }).CWI === 'object'
            && (window as unknown as { CWI?: unknown }).CWI !== null;
    } catch {
        return false;
    }
}

export async function connectBrc100(substrate: Brc100Substrate = 'auto'): Promise<Brc100Signer> {
    const [{ createContext, signBsm }, { MESSAGE_SIGNING_PROTOCOL }, { WalletClient }] =
        await Promise.all([
            import('@1sat/actions'),
            import('@1sat/types'),
            import('@bsv/sdk'),
        ]);

    const wallet = new WalletClient(substrate);
    try {
        await wallet.connectToSubstrate();
    } catch {
        throw new Error(noWalletMessage(substrate));
    }
    await wallet.waitForAuthentication({});

    const ctx = createContext(wallet, { chain: 'main' });

    const { PublicKey } = await import('@bsv/sdk');
    const { publicKey } = await wallet.getPublicKey({
        protocolID: MESSAGE_SIGNING_PROTOCOL,
        keyID: 'identity',
        forSelf: true,
    });
    const pub = PublicKey.fromString(publicKey);

    return {
        address: pub.toAddress(),
        pubkey: publicKey,
        sign: async (message: string) => {
            const res = await signBsm.execute(ctx, { message });
            if (res.error) throw new Error(res.error);
            if (!res.address || !res.pubKey || !res.sig) {
                throw new Error('The wallet returned an incomplete signature.');
            }
            return { address: res.address, pubkey: res.pubKey, signature: res.sig };
        },
    };
}

export const SEAL_CEREMONY_PROTOCOL: [2, string] = [2, 'bitsign document'];
export const SEAL_CEREMONY_KEY_ID = 'ceremony';

export async function connectSealSigner(substrate: Brc100Substrate = 'auto', keyID: string = SEAL_CEREMONY_KEY_ID): Promise<Brc100Signer> {
    const { WalletClient, PublicKey, Utils } = await import('@bsv/sdk');
    const wallet = new WalletClient(substrate);
    try {
        await wallet.connectToSubstrate();
    } catch {
        throw new Error(noWalletMessage(substrate));
    }
    await wallet.waitForAuthentication({});
    const keyArgs = { protocolID: SEAL_CEREMONY_PROTOCOL, keyID: (keyID || SEAL_CEREMONY_KEY_ID).slice(0, 800), counterparty: 'anyone' as const };
    const { publicKey } = await wallet.getPublicKey({ ...keyArgs, forSelf: true });
    const address = PublicKey.fromString(publicKey).toAddress();
    return {
        address,
        pubkey: publicKey,
        sign: async (message: string) => {
            const { signature } = await wallet.createSignature({ ...keyArgs, data: Utils.toArray(message, 'utf8') });
            if (!signature?.length) throw new Error('The wallet returned an incomplete signature.');
            return { address, pubkey: publicKey, signature: Utils.toHex(signature) };
        },
    };
}
