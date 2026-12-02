'use client';

import { useState, type ElementType } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ASK_B_PATH, askBMessage, redactError, storeAskBPrefill } from '@/lib/error-report';

export function ErrorActions({ error, signedIn, className = '' }: { error: unknown; signedIn?: boolean; className?: string }) {
    const router = useRouter();
    const pathname = usePathname();
    const [copied, setCopied] = useState(false);
    const text = redactError(error);
    if (!text) return null;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {  }
    };
    const ask = () => {
        storeAskBPrefill(askBMessage(error, { path: pathname || undefined, signedIn }));
        router.push(ASK_B_PATH);
    };

    const btn = 'pointer-events-auto rounded-full border border-[#2A2A2C] px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:border-[#F5C542] hover:text-[#F5C542]';
    return (
        <span className={`ml-2 inline-flex select-none items-center gap-1.5 align-middle ${className}`}>
            <button type="button" onClick={() => void copy()} className={btn} aria-label="Copy this error">{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" onClick={ask} className={btn} aria-label="Ask b about this error">Ask b</button>
        </span>
    );
}

export default function ErrorNotice({ message, as: Tag = 'p', className = '', role, signedIn }: {
    message: unknown;
    as?: ElementType;
    className?: string;
    role?: string;
    signedIn?: boolean;
}) {
    const text = typeof message === 'string' ? message : message instanceof Error ? message.message : String(message ?? '');
    if (!text) return null;
    return (
        <Tag role={role} className={`select-text ${className}`}>
            <span>{text}</span>
            <ErrorActions error={text} signedIn={signedIn} />
        </Tag>
    );
}
