import { MAX_BODY_TX_BYTES } from '@/lib/feed/ingest-check';
import type { Script, WalletInterface } from '@bsv/sdk';
import { aipSignWith, aipSignWithKey, authorBindingMessage } from './script';
import { tolerantOfPLabels } from '@/lib/p-label-fallback';

export type FeedWallet = 'bwalletx' | 'phone' | 'brc100' | 'bitsign';

export const FEED_WALLETS: readonly FeedWallet[] = ['bwalletx', 'phone', 'brc100', 'bitsign'];

export const FEED_WALLET_LABELS: Record<FeedWallet, string> = {
    bwalletx: 'bWalletX (this browser)',
    phone: 'bWalletX on your phone (scan a QR)',
    brc100: 'BSV Desktop / other BRC-100 wallet',
    bitsign: 'Older bChatX browser wallet',
};

export function walletRefusalMessage(e: unknown): string | null {
    const o = (e && typeof e === 'object' ? e : null) as { code?: unknown; description?: unknown; error?: { code?: unknown; message?: unknown } } | null;
    const code = o?.code ?? o?.error?.code;
    if (code === 'ERR_PERMISSION_DENIED' || code === 4001) return REFUSED;
    const m = e instanceof Error ? e.message : typeof e === 'string' ? e
        : typeof o?.description === 'string' ? o.description : typeof o?.error?.message === 'string' ? o.error.message : '';
    if (!/permission denied|denied|rejected|declined|cancell?ed|user closed|not authori[sz]ed/i.test(m)) return null;
    return REFUSED;
}

const REFUSED = 'Your wallet declined this, so nothing was posted. Tap again and approve it in the wallet to finish.';

export function defaultFeedWallet(remembered: FeedWallet | null, available: readonly FeedWallet[]): FeedWallet | null {
    if (remembered && available.includes(remembered)) return remembered;
    if (available.includes('bwalletx')) return 'bwalletx';
    return null;
}

export const isFeedWallet = (v: unknown): v is FeedWallet => typeof v === 'string' && (FEED_WALLETS as readonly string[]).includes(v);

export function orderFeedWallets(have: { bwalletxExtension: boolean; bitsign: boolean }): FeedWallet[] {
    return FEED_WALLETS.filter((w) => (w === 'bwalletx' ? have.bwalletxExtension : w === 'bitsign' ? have.bitsign : true));
}

export class NoPostingIdentityError extends Error {
    constructor() { super('Set up your posting profile first.'); this.name = 'NoPostingIdentityError'; }
}

export const BAP_PROTOCOL: [1, string] = [1, 'sigma'];
export const BAP_KEY_ID = 'identity';
export const BAP_BASKET = 'bap';

export function bapKeyIdFromTags(outputs: { tags?: string[] }[]): string | null {
    let max = 0;
    for (const o of outputs) {
        const t = o.tags?.find((x) => x.startsWith('seq:'));
        const n = t ? Number.parseInt(t.slice(4), 10) : 0;
        if (Number.isFinite(n) && n > max) max = n;
    }
    return max >= 1 ? `${BAP_KEY_ID}-${max}` : null;
}

const PREF = 'bchat.feed.wallet.v1';

export function rememberedFeedWallet(): FeedWallet | null {
    try {
        const v = localStorage.getItem(PREF);
        return isFeedWallet(v) ? v : null;
    } catch { return null; }
}
export function rememberFeedWallet(w: FeedWallet | null): void {
    try { if (w) localStorage.setItem(PREF, w); else localStorage.removeItem(PREF); } catch {  }
}

export const BWALLETX_RDNS = 'com.bwalletx.extension';

let discovered: WalletInterface | null = null;

async function discoverBwalletx(ms = 400): Promise<WalletInterface | null> {
    if (typeof window === 'undefined') return null;
    if (discovered) return discovered;
    discovered = await announceBwalletx(ms);
    return discovered;
}

async function announceBwalletx(ms: number): Promise<WalletInterface | null> {
    let found: WalletInterface | null = null;
    const on = (e: Event) => {
        const d = (e as CustomEvent<{ info?: { rdns?: string }; wallet?: WalletInterface }>).detail;
        if (d?.info?.rdns === BWALLETX_RDNS && d.wallet) found = d.wallet;
    };
    window.addEventListener('brc100:announceWallet', on);
    try {
        window.dispatchEvent(new Event('brc100:requestWallet'));
        const end = Date.now() + ms;
        while (!found && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
        return found;
    } finally {
        window.removeEventListener('brc100:announceWallet', on);
    }
}

export async function availableFeedWallets(): Promise<FeedWallet[]> {
    const [{ getExistingWallet }, ext] = await Promise.all([import('@/lib/no-local-wallet'), discoverBwalletx()]);
    return orderFeedWallets({ bwalletxExtension: !!ext, bitsign: !!getExistingWallet() });
}

async function walletFor(kind: Exclude<FeedWallet, 'bitsign'>): Promise<WalletInterface> {
    if (kind === 'bwalletx') {
        const w = await discoverBwalletx(1500);
        if (!w) throw new Error('bWalletX did not answer in this browser. Unlock the extension, or post with bWalletX on your phone.');
        return w;
    }
    if (kind === 'phone') return (await import('./phone-wallet')).phoneWallet();
    const [{ WalletClient }, { isBrc100Available }] = await Promise.all([import('@bsv/sdk'), import('@/lib/brc100-wallet')]);
    const wallet = new WalletClient(isBrc100Available() ? 'window.CWI' : 'json-api');
    await wallet.connectToSubstrate();
    return wallet;
}

export async function brc100WalletFor(kind: FeedWallet): Promise<WalletInterface> {
    if (kind === 'bitsign') throw new Error('Private posts need bWalletX or another BRC-100 wallet. Change wallet and try again.');
    return walletFor(kind);
}

export interface ActionExtras { labels?: string[]; options?: Record<string, unknown> }

export function postingProfile(name: string, image?: string | null): Record<string, unknown> {
    const n = name.trim().replace(/\s+/g, ' ').slice(0, 64);
    if (!n) throw new Error('Enter a name for your profile.');
    const profile: Record<string, unknown> = { '@type': 'Person', name: n };
    if (image && /^https:\/\/[^\s"<>]+$/i.test(image) && image.length <= 512) profile.image = image;
    return profile;
}

export async function setUpPostingIdentity(kind: FeedWallet, name: string, image?: string | null): Promise<void> {
    if (kind === 'bitsign') throw new Error('The bit-sign browser wallet signs with its own key and needs no setup.');
    const profile = postingProfile(name, image);
    const [wallet, { createContext, updateProfile }] = await Promise.all([walletFor(kind), import('@1sat/actions')]);
    const res = await updateProfile.execute(createContext(tolerantOfPLabels(wallet), { chain: 'main' }), { profile });
    if (res.error) throw new Error(/insufficient|funds/i.test(res.error) ? 'Your wallet needs a little BSV to set this up.' : res.error);
}

export interface Published { txid: string; rawTx: string; relay: boolean; binding: string | null }

export interface FeedPayment {
    address: string; satoshis: number; lockingScript: Script;
    fee?: { address: string; satoshis: number; lockingScript: Script };
    home?: { address: string; satoshis: number; lockingScript: Script; app?: string };
    label?: string;
    extra?: { address: string; satoshis: number; lockingScript: Script; label: string }[];
}

async function viaWallet(kind: Exclude<FeedWallet, 'bitsign'>, script: Script, description: string, handle: string, payment?: FeedPayment, extras?: ActionExtras): Promise<Published> {
    const [wallet, { Transaction, Utils, BSM }] = await Promise.all([walletFor(kind), import('@bsv/sdk')]);
    const { outputs } = await wallet.listOutputs({ basket: BAP_BASKET, tags: ['type:id'], includeTags: true, limit: 100 });
    const keyID = bapKeyIdFromTags(outputs);
    if (!keyID) throw new NoPostingIdentityError();
    const signer = {
        signHash: async (hash: number[]) => {
            const { signature } = await wallet.createSignature({
                protocolID: BAP_PROTOCOL, keyID, counterparty: 'self', hashToDirectlySign: hash,
            });
            return Array.from(signature);
        },
        publicKey: async () => (await wallet.getPublicKey({
            protocolID: BAP_PROTOCOL, keyID, counterparty: 'self', forSelf: true,
        })).publicKey,
    };
    const signed = await aipSignWith(script, signer);
    const res = await wallet.createAction({
        description,
        outputs: [
            { satoshis: 0, lockingScript: signed.toHex(), outputDescription: 'bChat feed (OP_RETURN)' },
            ...(payment ? [{
                satoshis: payment.satoshis, lockingScript: payment.lockingScript.toHex(),
                outputDescription: (payment.label ?? `Pay author ${payment.address}`).slice(0, 50),
            }] : []),
            ...(payment?.fee ? [{
                satoshis: payment.fee.satoshis, lockingScript: payment.fee.lockingScript.toHex(),
                outputDescription: `App fee ${payment.fee.address}`,
            }] : []),
            ...(payment?.home ? [{
                satoshis: payment.home.satoshis, lockingScript: payment.home.lockingScript.toHex(),
                outputDescription: `Home app ${payment.home.address}`,
            }] : []),
            ...(payment?.extra ?? []).map((x) => ({
                satoshis: x.satoshis, lockingScript: x.lockingScript.toHex(), outputDescription: x.label.slice(0, 50),
            })),
        ],
        ...(extras?.labels?.length ? { labels: extras.labels } : {}),
        options: { acceptDelayedBroadcast: false, randomizeOutputs: false, ...(extras?.options ?? {}) },
    });
    if (!res?.txid) throw new Error('The wallet did not return a transaction id, so nothing was posted.');
    let rawTx = '';
    if (res.tx) {
        try { rawTx = Transaction.fromAtomicBEEF(Array.from(res.tx)).toHex(); } catch { rawTx = Utils.toHex(Array.from(res.tx)); }
    }
    const binding = await bindingWith(signer, BSM.magicHash(Utils.toArray(authorBindingMessage(handle, res.txid), 'utf8'))).catch(() => null);
    return { txid: res.txid, rawTx, relay: false, binding };
}

async function bindingWith(signer: { signHash: (h: number[]) => Promise<number[]>; publicKey: () => Promise<string> }, hash: number[]): Promise<string> {
    const { Signature, PublicKey, BigNumber } = await import('@bsv/sdk');
    const sig = Signature.fromDER(await signer.signHash(hash));
    const pub = PublicKey.fromString(await signer.publicKey());
    return sig.toCompact(sig.CalculateRecoveryFactor(pub, new BigNumber(hash)), true, 'base64') as string;
}

async function viaBitsign(script: Script, description: string, handle: string, payment?: FeedPayment): Promise<Published> {
    const { getExistingWallet, buildSendToScriptFromWallet } = await import('@/lib/no-local-wallet');
    const w = getExistingWallet();
    if (!w) throw new Error('Your bit-sign wallet is locked or not set up on this device. Unlock it in Wallet, then post.');
    const signed = aipSignWithKey(script, w.privateKey);
    const { rawHex, txid } = await buildSendToScriptFromWallet(signed.toHex(), 0,
        payment ? [
            { lockingScriptHex: payment.lockingScript.toHex(), satoshis: payment.satoshis, label: payment.label ?? 'Pay author' },
            ...(payment.fee ? [{ lockingScriptHex: payment.fee.lockingScript.toHex(), satoshis: payment.fee.satoshis, label: 'App fee' }] : []),
            ...(payment.home ? [{ lockingScriptHex: payment.home.lockingScript.toHex(), satoshis: payment.home.satoshis, label: payment.home.app ? `Home app (${payment.home.app})` : 'Home app' }] : []),
            ...(payment.extra ?? []).map((x) => ({ lockingScriptHex: x.lockingScript.toHex(), satoshis: x.satoshis, label: x.label })),
        ] : [],
        { purpose: description || 'Post to the bChatX feed', label: 'Your post' });
    const { BSM, Utils } = await import('@bsv/sdk');
    const binding = BSM.sign(Utils.toArray(authorBindingMessage(handle, txid), 'utf8'), w.privateKey) as string;
    return { txid, rawTx: rawHex, relay: true, binding };
}

export async function signAndPublish(
    wallet: FeedWallet,
    script: Script,
    description: string,
    handle: string,
    payment?: FeedPayment,
    extras?: ActionExtras,
): Promise<{ txid: string; ingested: boolean }> {
    const out = wallet === 'bitsign' ? await viaBitsign(script, description, handle, payment) : await viaWallet(wallet, script, description, handle, payment, extras);
    const big = !out.relay && typeof out.rawTx === 'string' && out.rawTx.length / 2 > MAX_BODY_TX_BYTES;
    if (out.relay && typeof out.rawTx === 'string' && out.rawTx.length / 2 > MAX_BODY_TX_BYTES) throw new Error('That post is too big for the built-in wallet. Post big videos with bWalletX.');
    let res = null as unknown as Response;
    for (let i = 0; i < (big ? 6 : 1); i++) {
        if (i) await new Promise((r) => setTimeout(r, 4000));
        res = await fetch('/api/feed/published', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(big ? { txid: out.txid, binding: out.binding } : { txid: out.txid, rawTx: out.rawTx, relay: out.relay, binding: out.binding }),
        });
        if (res.status !== 503) break;
    }
    const body = (await res.json().catch(() => ({}))) as { error?: string; ingested?: boolean };
    if (!res.ok && out.relay) throw new Error(body.error || `Could not broadcast (${res.status}).`);
    return { txid: out.txid, ingested: !!body.ingested };
}

export async function payOutputs(
    wallet: FeedWallet,
    outputs: readonly { lockingScriptHex: string; satoshis: number; label: string }[],
    description: string,
): Promise<{ txid: string; rawTx: string; relay: boolean }> {
    if (!outputs.length) throw new Error('Nothing to pay.');
    const { assertNotP2shScript } = await import('@/lib/p2sh-guard');
    for (const o of outputs) assertNotP2shScript(o.lockingScriptHex);
    if (wallet === 'bitsign') {
        const { getExistingWallet, buildSendToScriptFromWallet } = await import('@/lib/no-local-wallet');
        if (!getExistingWallet()) throw new Error('Your bit-sign wallet is locked or not set up on this device. Unlock it in Wallet, then try again.');
        const [first, ...rest] = outputs;
        const { rawHex, txid } = await buildSendToScriptFromWallet(first.lockingScriptHex, first.satoshis,
            rest.map((o) => ({ lockingScriptHex: o.lockingScriptHex, satoshis: o.satoshis, label: o.label })),
            { purpose: description, label: first.label });
        return { txid, rawTx: rawHex, relay: true };
    }
    const [w, { Transaction }] = await Promise.all([walletFor(wallet), import('@bsv/sdk')]);
    const res = await w.createAction({
        description: description.slice(0, 50),
        outputs: outputs.map((o) => ({ satoshis: o.satoshis, lockingScript: o.lockingScriptHex, outputDescription: o.label.slice(0, 50) })),
        options: { acceptDelayedBroadcast: false, randomizeOutputs: false },
    });
    if (!res?.txid) throw new Error('The wallet did not return a transaction id, so nothing was sent.');
    let rawTx = '';
    if (res.tx) {
        try { rawTx = Transaction.fromAtomicBEEF(Array.from(res.tx)).toHex(); } catch { rawTx = ''; }
    }
    return { txid: res.txid, rawTx, relay: false };
}
