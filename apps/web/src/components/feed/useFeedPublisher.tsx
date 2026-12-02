'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Script } from '@bsv/sdk';
import {
    availableFeedWallets, defaultFeedWallet, FEED_WALLET_LABELS, walletRefusalMessage, NoPostingIdentityError, rememberedFeedWallet, rememberFeedWallet,
    setUpPostingIdentity, signAndPublish, brc100WalletFor, payOutputs, type ActionExtras, type FeedPayment, type FeedWallet,
} from '@/lib/feed/publish-client';

type Step =
    | { k: 'choose'; options: FeedWallet[] }
    | { k: 'pair'; link: string; qr: string; code: string | null; error: string }
    | { k: 'identity'; wallet: FeedWallet; name: string; avatar: string | null; busy: boolean; error: string };

export function useFeedPublisher(handle: string | null) {
    const [step, setStep] = useState<Step | null>(null);
    const [current, setCurrent] = useState<FeedWallet | null>(null);
    const answer = useRef<((v: unknown) => void) | null>(null);
    const cancelPair = useRef<(() => void) | null>(null);

    useEffect(() => { queueMicrotask(() => setCurrent(rememberedFeedWallet())); }, []);

    const ask = <T,>(s: Step) => new Promise<T>((resolve) => { setStep(s); answer.current = resolve as (v: unknown) => void; });
    const settle = (v: unknown) => { const r = answer.current; answer.current = null; r?.(v); };

    const choose = useCallback(async (): Promise<FeedWallet | null> => {
        const avail = await availableFeedWallets();
        const auto = defaultFeedWallet(rememberedFeedWallet(), avail);
        if (auto) { rememberFeedWallet(auto); setCurrent(auto); return auto; }
        const w = await ask<FeedWallet | null>({ k: 'choose', options: avail });
        setStep(null);
        if (w) { rememberFeedWallet(w); setCurrent(w); }
        return w;
    }, []);

    const pairPhone = useCallback(async (): Promise<boolean> => {
        const [{ startPhonePairing }, QR] = await Promise.all([import('@/lib/feed/phone-wallet'), import('qrcode')]);
        for (;;) {
            let code: string | null = null;
            const h = await startPhonePairing((c) => { code = c; setStep((s) => (s?.k === 'pair' ? { ...s, code: c } : s)); });
            cancelPair.current = h.cancel;
            const qr = await QR.toDataURL(h.link, { margin: 1, width: 240 });
            const waiting = ask<'cancel' | 'retry'>({ k: 'pair', link: h.link, qr, code, error: '' });
            const outcome = await Promise.race([
                h.done.then(() => 'paired' as const, (e: Error) => e),
                waiting,
            ]);
            cancelPair.current = null;
            if (outcome === 'paired') { answer.current = null; setStep(null); return true; }
            if (outcome === 'cancel') { h.cancel(); setStep(null); return false; }
            if (outcome === 'retry') { h.cancel(); continue; }
            setStep((s) => (s?.k === 'pair' ? { ...s, error: outcome.message } : s));
            const again = await waiting;
            if (again !== 'retry') { setStep(null); return false; }
        }
    }, []);

    const setUpIdentity = useCallback(async (wallet: FeedWallet): Promise<boolean> => {
        const me = await fetch('/api/feed/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as
            { avatar?: string | null } | null;
        const ok = await ask<boolean>({ k: 'identity', wallet, name: handle ?? '', avatar: me?.avatar ?? null, busy: false, error: '' });
        setStep(null);
        return ok;
    }, [handle]);

    const confirmIdentity = async () => {
        if (step?.k !== 'identity' || step.busy) return;
        setStep({ ...step, busy: true, error: '' });
        try {
            await setUpPostingIdentity(step.wallet, step.name, step.avatar);
            settle(true);
        } catch (e) {
            setStep({ ...step, busy: false, error: e instanceof Error ? e.message : 'Could not set that up.' });
        }
    };

    const publish = useCallback(async (makeScript: () => Script, description: string, payment?: FeedPayment, extras?: ActionExtras): Promise<{ txid: string; ingested: boolean } | null> => {
        if (!handle) throw new Error('Sign in to post.');
        const wallet = await choose();
        if (!wallet) return null;
        const { storedPhonePairing, PhoneNotPairedError } = await import('@/lib/feed/phone-wallet');
        if (wallet === 'phone' && !storedPhonePairing() && !(await pairPhone())) return null;
        for (let attempt = 0; ; attempt++) {
            try {
                return await signAndPublish(wallet, makeScript(), description, handle, payment, extras);
            } catch (e) {
                const refused = walletRefusalMessage(e);
                if (refused) throw new Error(refused);
                if (attempt > 1) throw e;
                if (e instanceof NoPostingIdentityError) {
                    if (!(await setUpIdentity(wallet))) return null;
                    continue;
                }
                if (e instanceof PhoneNotPairedError) {
                    if (!(await pairPhone())) return null;
                    continue;
                }
                throw e;
            }
        }
    }, [handle, choose, pairPhone, setUpIdentity]);

    const pay = useCallback(async (outputs: Parameters<typeof payOutputs>[1], description: string): Promise<Awaited<ReturnType<typeof payOutputs>> | null> => {
        if (!handle) throw new Error('Sign in to pay.');
        const wallet = await choose();
        if (!wallet) return null;
        const { storedPhonePairing, PhoneNotPairedError } = await import('@/lib/feed/phone-wallet');
        if (wallet === 'phone' && !storedPhonePairing() && !(await pairPhone())) return null;
        for (let attempt = 0; ; attempt++) {
            try {
                return await payOutputs(wallet, outputs, description);
            } catch (e) {
                const refused = walletRefusalMessage(e);
                if (refused) throw new Error(refused);
                if (attempt === 0 && e instanceof PhoneNotPairedError) {
                    if (!(await pairPhone())) return null;
                    continue;
                }
                throw e;
            }
        }
    }, [handle, choose, pairPhone]);

    const brc100 = useCallback(async () => {
        const wallet = await choose();
        if (!wallet) return null;
        const { storedPhonePairing } = await import('@/lib/feed/phone-wallet');
        if (wallet === 'phone' && !storedPhonePairing() && !(await pairPhone())) return null;
        return brc100WalletFor(wallet);
    }, [choose, pairPhone]);

    const changeWallet = () => { rememberFeedWallet(null); setCurrent(null); };

    const close = () => {
        cancelPair.current?.();
        if (step?.k === 'pair') settle('cancel');
        else if (step?.k === 'identity') settle(false);
        else settle(null);
        setStep(null);
    };

    const card = 'w-full max-w-sm rounded-3xl border border-[#F5C542]/25 bg-[#0B0A08] p-6 shadow-[0_0_60px_rgba(245,197,66,0.08)]';
    const brand = (
        <div className="mb-4 flex items-center gap-2">
            <svg viewBox="23 8 74 100" className="h-5 w-5" aria-hidden="true">
                <mask id="pub-b-hole"><rect width="140" height="140" fill="#fff" /><circle cx="60" cy="72" r="15" fill="#000" /></mask>
                <g fill="#F5C542" mask="url(#pub-b-hole)"><polygon points="45,12 45,76 27,76 27,30" /><circle cx="60" cy="72" r="33" /></g>
            </svg>
            <span className="text-[14px] font-extrabold tracking-tight text-white">bChat<span className="text-[#F5C542]">X</span></span>
        </div>
    );
    const modal = step ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center" onClick={close}>
            <div className={card} onClick={(e) => e.stopPropagation()}>
                {brand}
                {step.k === 'choose' && (
                    <>
                        <p className="text-[20px] font-extrabold tracking-tight text-white">Post with which wallet?</p>
                        <p className="mt-1.5 text-[13px] leading-snug text-zinc-400">It signs and pays the network fee (a fraction of a cent). bChatX never holds your key.</p>
                        <div className="mt-3 space-y-2">
                            {step.options.map((w) => (
                                <button key={w} onClick={() => settle(w)}
                                    className={`block w-full rounded-2xl border px-4 py-3 text-left text-[14px] font-semibold transition-colors ${w === 'bwalletx' ? 'border-[#F5C542]/60 bg-[#F5C542]/10 text-white hover:bg-[#F5C542]/20' : 'border-white/10 bg-white/[0.03] text-zinc-200 hover:border-[#F5C542]/40'}`}>
                                    {FEED_WALLET_LABELS[w]}
                                </button>
                            ))}
                        </div>
                        {!step.options.includes('bwalletx') && (
                            <p className="mt-2 text-[11px] text-zinc-500">
                                Using bWalletX on a computer? <a href="https://bwalletx.com/extension" target="_blank" rel="noopener noreferrer" className="text-[#F5C542] underline-offset-2 hover:underline">Get the extension</a>, or pick the phone option and paste the link into web.bwalletx.com.
                            </p>
                        )}
                    </>
                )}
                {step.k === 'pair' && (
                    <>
                        <p className="text-[20px] font-extrabold tracking-tight text-white">Connect bWalletX</p>
                        <p className="mt-1 text-[12px] text-zinc-400">
                            Scan with your phone&apos;s camera, or in bWalletX: Settings › Paired websites › Scan to connect.
                        </p>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={step.qr} alt="Pairing code for bWalletX" className="mx-auto mt-3 h-56 w-56 rounded-lg bg-white p-2" />
                        {step.code ? (
                            <p className="mt-3 text-center text-[13px] text-zinc-200">
                                Check your phone shows <span className="font-mono text-[18px] font-semibold tracking-widest text-[#F5C542]">{step.code}</span>, then tap Connect there.
                            </p>
                        ) : (
                            <button onClick={() => void navigator.clipboard?.writeText(step.link)}
                                className="mt-3 w-full text-center text-[12px] text-zinc-500 underline hover:text-zinc-300">
                                Copy link (for the bWalletX extension or web.bwalletx.com)
                            </button>
                        )}
                        {step.error && <p className="mt-2 text-[12px] text-red-400">{step.error}</p>}
                        <div className="mt-3 flex gap-2">
                            <button onClick={close} className="flex-1 rounded-full border border-white/10 py-2.5 text-[14px] font-semibold text-zinc-300 hover:bg-white/5">Cancel</button>
                            {step.error && <button onClick={() => settle('retry')} className="flex-1 rounded-full bg-[#F5C542] py-2.5 text-[14px] font-bold text-black hover:bg-[#FFD24D]">New code</button>}
                        </div>
                    </>
                )}
                {step.k === 'identity' && (
                    <>
                        <p className="text-[20px] font-extrabold tracking-tight text-white">Set up your posting profile</p>
                        <p className="mt-1 text-[12px] leading-snug text-zinc-400">
                            A name and photo that sign your posts on-chain, so every BSV app knows they&apos;re yours. Costs a fraction of a cent.
                        </p>
                        <label className="mt-3 block text-[12px] text-zinc-500">Name
                            <input value={step.name} onChange={(e) => setStep({ ...step, name: e.target.value })} maxLength={64}
                                className="mt-1 w-full rounded-full border border-white/10 bg-black px-4 py-2.5 text-[14px] text-white focus:border-[#F5C542] focus:outline-none" />
                        </label>
                        {step.avatar && (
                            <div className="mt-2 flex items-center gap-2 text-[12px] text-zinc-500">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={step.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                                <span>Your bChatX photo</span>
                                <button onClick={() => setStep({ ...step, avatar: null })} className="ml-auto underline hover:text-zinc-300">Leave out</button>
                            </div>
                        )}
                        {step.error && <p className="mt-2 text-[12px] text-red-400">{step.error}</p>}
                        <div className="mt-4 flex gap-2">
                            <button onClick={close} disabled={step.busy} className="flex-1 rounded-full border border-white/10 py-2.5 text-[14px] font-semibold text-zinc-300 hover:bg-white/5">Not now</button>
                            <button onClick={() => void confirmIdentity()} disabled={step.busy || !step.name.trim()}
                                className="flex-1 rounded-full bg-[#F5C542] py-2.5 text-[14px] font-bold text-black hover:bg-[#FFD24D] disabled:opacity-40">
                                {step.busy ? 'Approve in your wallet…' : 'Set up and post'}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    ) : null;

    return { publish, pay, brc100, walletModal: modal, currentWallet: current, changeWallet };
}
