import type { WalletInterface } from '@bsv/sdk';

export const isUnsupportedPLabel = (e: unknown): boolean =>
    /unsupported p-label scheme/i.test(e instanceof Error ? e.message : typeof e === 'string' ? e : String((e as { message?: unknown })?.message ?? ''));

export const withoutPLabels = (labels: readonly string[] | undefined): string[] | undefined =>
    labels?.filter((l) => !/^p /.test(l));

export function tolerantOfPLabels<W extends WalletInterface>(wallet: W): W {
    const createAction: WalletInterface['createAction'] = async (args, originator) => {
        try {
            return await wallet.createAction(args, originator);
        } catch (e) {
            if (!isUnsupportedPLabel(e) || !args.labels?.some((l) => /^p /.test(l))) throw e;
            return wallet.createAction({ ...args, labels: withoutPLabels(args.labels) }, originator);
        }
    };
    return new Proxy(wallet, {
        get(target, prop, receiver) {
            if (prop === 'createAction') return createAction;
            const v = Reflect.get(target, prop, receiver);
            return typeof v === 'function' ? v.bind(target) : v;
        },
    });
}
