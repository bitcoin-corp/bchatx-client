export interface Theme {
    key: string;
    label: string;
    chip: string;
    light?: true;
}

export const THEMES: ReadonlyArray<Theme> = [
    { key: 'mono', label: 'Mono', chip: '#000000' },
    { key: 'light', label: 'Daylight', chip: '#eef0f4', light: true },
    { key: 'midnight', label: 'Midnight', chip: '#0b0b0d' },
    { key: 'azure', label: 'Azure', chip: '#17212b' },
    { key: 'grape', label: 'Grape', chip: '#160a22' },
    { key: 'slate', label: 'Slate', chip: '#0f172a' },
    { key: 'scarlet', label: 'Scarlet', chip: '#140709' },
];

export type ThemeKey = (typeof THEMES)[number]['key'];

export const DEFAULT_THEME: ThemeKey = 'mono';

export const LS_THEME = 'bchat.theme';

export const LS_LAST_DARK = 'bchat.theme.lastDark';

const RENAMED: Record<string, ThemeKey> = { telegram: 'azure' };

export function normalizeTheme(raw: unknown): ThemeKey {
    const v = typeof raw === 'string' ? (RENAMED[raw] ?? raw) : '';
    return THEMES.some((t) => t.key === v) ? v : DEFAULT_THEME;
}

export function isLightTheme(key: ThemeKey): boolean {
    return THEMES.find((t) => t.key === key)?.light === true;
}

export function toggleNight(current: ThemeKey, lastDark: ThemeKey): ThemeKey {
    return isLightTheme(current) ? lastDark : 'light';
}

export function nightIsOn(current: ThemeKey): boolean {
    return !isLightTheme(current);
}

export function themeBootScript(): string {
    return `(function(){try{var t=localStorage.getItem(${JSON.stringify(LS_THEME)});`
        + `if(t==='telegram')t='azure';`
        + `var ok=${JSON.stringify(THEMES.map((t) => t.key))};`
        + `document.documentElement.dataset.theme=ok.indexOf(t)>-1?t:${JSON.stringify(DEFAULT_THEME)};`
        + `}catch(e){document.documentElement.dataset.theme=${JSON.stringify(DEFAULT_THEME)};}})();`;
}
