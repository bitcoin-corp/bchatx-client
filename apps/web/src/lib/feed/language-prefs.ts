export type LanguagePrefs = {
    filterStrong: boolean;
    hideTwetch: boolean;
    showExternalImages: boolean;
    hideBoosted: boolean;
};
export type PrefKey = keyof LanguagePrefs;
export type PrefStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const PREF_KEYS: Record<PrefKey, string> = {
    filterStrong: 'bchat.feed.filterStrong',
    hideTwetch: 'bchat.feed.hideTwetch',
    showExternalImages: 'bchat.feed.showExternalImages',
    hideBoosted: 'bchat.feed.hideBoosted',
};
export const DEFAULT_PREFS: LanguagePrefs = { filterStrong: false, hideTwetch: false, showExternalImages: true, hideBoosted: false };

export function readPref(storage: PrefStorage | null | undefined, k: PrefKey): boolean {
    try {
        const v = storage?.getItem(PREF_KEYS[k]);
        return v == null ? DEFAULT_PREFS[k] : v === '1';
    } catch { return DEFAULT_PREFS[k]; }
}

export function loadPrefs(storage: PrefStorage | null | undefined): LanguagePrefs {
    return { filterStrong: readPref(storage, 'filterStrong'), hideTwetch: readPref(storage, 'hideTwetch'), showExternalImages: readPref(storage, 'showExternalImages'), hideBoosted: readPref(storage, 'hideBoosted') };
}

export function savePref(storage: PrefStorage | null | undefined, k: PrefKey, v: boolean): boolean {
    if (!storage) return false;
    try { if (v === DEFAULT_PREFS[k]) storage.removeItem(PREF_KEYS[k]); else storage.setItem(PREF_KEYS[k], v ? '1' : '0'); return true; } catch { return false; }
}

export const encodePrefs = (p: LanguagePrefs): string =>
    [p.filterStrong, p.hideTwetch, p.showExternalImages, p.hideBoosted].map((b) => (b ? '1' : '0')).join('');
export const decodePrefs = (s: string): LanguagePrefs => ({ filterStrong: s[0] === '1', hideTwetch: s[1] === '1', showExternalImages: s[2] === '1', hideBoosted: s[3] === '1' });

export const nextToggle = (prefs: LanguagePrefs, k: PrefKey): boolean => !prefs[k];
