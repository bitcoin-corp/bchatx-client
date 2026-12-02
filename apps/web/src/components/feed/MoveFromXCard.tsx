'use client';

import { useEffect, useState } from 'react';

const KEY = 'bchatx.movefromx.dismissed.v1';

export default function MoveFromXCard() {
    const [show, setShow] = useState(false);
    useEffect(() => {
        let dismissed = false;
        try { dismissed = localStorage.getItem(KEY) === '1'; } catch {  }
        if (!dismissed) queueMicrotask(() => setShow(true));
    }, []);
    if (!show) return null;
    const close = () => { setShow(false); try { localStorage.setItem(KEY, '1'); } catch {  } };
    return (
        <div className="flex items-center gap-3 border-b border-zinc-900 px-4 py-3 text-[13px]">
            <span className="flex-1 text-zinc-300">
                Moving from X? <a href="/settings/x-import" className="font-semibold text-[#FFD24D] underline">Bring your posts with you</a> and keep them in your wallet.
            </span>
            <button type="button" onClick={close} aria-label="Dismiss" className="shrink-0 rounded-full px-2 text-zinc-500 hover:text-white">×</button>
        </div>
    );
}
