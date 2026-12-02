'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { canonicalTicker } from '@bchatx/feed';

export default function RoomPicker({ initial = '' }: { initial?: string }) {
    const router = useRouter();
    const [value, setValue] = useState(initial);
    const [error, setError] = useState('');
    return (
        <form
            className="mt-6 flex gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                const t = canonicalTicker(value);
                if (!t) { setError('Use 1 to 32 letters, numbers or _.'); return; }
                router.push(`/room/${t}`);
            }}
        >
            <label className="sr-only" htmlFor="room-ticker">Room ticker</label>
            <input
                id="room-ticker"
                value={value}
                onChange={(e) => { setValue(e.target.value); setError(''); }}
                placeholder="$TICKER"
                autoCapitalize="characters"
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-black">Open</button>
            {error ? <p role="alert" className="basis-full text-xs text-amber-300">{error}</p> : null}
        </form>
    );
}
