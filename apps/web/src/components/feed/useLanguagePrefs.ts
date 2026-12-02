'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { decodePrefs, encodePrefs, loadPrefs, nextToggle, savePref, type LanguagePrefs, type PrefKey } from '@/lib/feed/language-prefs';

export type { LanguagePrefs } from '@/lib/feed/language-prefs';
const EVENT = 'bchat-language-prefs';

const storage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const getSnapshot = (): string => encodePrefs(loadPrefs(storage()));
function subscribe(cb: () => void) {
    window.addEventListener('storage', cb);
    window.addEventListener(EVENT, cb);
    return () => { window.removeEventListener('storage', cb); window.removeEventListener(EVENT, cb); };
}

export function useLanguagePrefs(): LanguagePrefs & { set: (k: PrefKey, v: boolean) => void; toggle: (k: PrefKey) => void } {
    const s = useSyncExternalStore(subscribe, getSnapshot, () => '0000');
    const prefs = decodePrefs(s);
    const set = useCallback((k: PrefKey, v: boolean) => {
        savePref(storage(), k, v);
        window.dispatchEvent(new Event(EVENT));
    }, []);
    const toggle = useCallback((k: PrefKey) => {
        set(k, nextToggle(decodePrefs(getSnapshot()), k));
    }, [set]);
    return { ...prefs, set, toggle };
}
