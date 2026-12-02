export type Brc100Substrate = 'auto' | 'window.CWI' | 'json-api' | 'XDM';

export interface Brc100Door {
    id: 'desktop' | 'extension';
    label: string;
    sub: string;
    substrate: Brc100Substrate;
}

export const BRC100_DOORS: ReadonlyArray<Brc100Door> = [
    {
        id: 'desktop',
        label: 'Sign in with Metanet Desktop',
        sub: 'Or any BRC-100 wallet serving the JSON API on this machine.',
        substrate: 'json-api',
    },
    {
        id: 'extension',
        label: 'Yours (classic)',
        sub: 'The Yours browser extension, or any extension that injects window.CWI.',
        substrate: 'window.CWI',
    },
];

export type DetectionState =
    | 'extension'
    | 'unknown';

export function detectionState(f: { hasWindowCwi: boolean; hasLegacyYours: boolean }): DetectionState {
    return f.hasWindowCwi || f.hasLegacyYours ? 'extension' : 'unknown';
}

export function detectionHint(state: DetectionState): string | null {
    if (state === 'extension') return null;
    return 'No browser extension announced itself. A desktop wallet cannot be seen from this '
        + 'page at all — if Metanet Desktop is running, press it and it will connect.';
}

export function ambiguityNote(state: DetectionState): string | null {
    if (state !== 'extension') return null;
    return 'A browser wallet is also available here. Each button connects to the one it names, '
        + 'so pick the wallet you mean.';
}
