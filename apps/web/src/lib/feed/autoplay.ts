export type Candidate = { id: string; ratio: number; centreDistance: number };

export const AUTOPLAY_MIN_RATIO = 0.6;

export function pickWinner(cands: Iterable<Candidate>): string | null {
    let best: Candidate | null = null;
    for (const c of cands) {
        if (c.ratio < AUTOPLAY_MIN_RATIO) continue;
        if (!best || c.centreDistance < best.centreDistance) best = c;
    }
    return best?.id ?? null;
}

type Listener = () => void;
const listeners = new Set<Listener>();
const cands = new Map<string, Candidate>();
let winner: string | null = null;
let soundOn = false;
const emit = () => listeners.forEach((l) => l());

export function subscribeAutoplay(l: Listener): () => void {
    listeners.add(l);
    return () => { listeners.delete(l); };
}

export const currentWinner = () => winner;
export const soundPreferred = () => soundOn;

export function setSoundPreferred(on: boolean) {
    if (soundOn === on) return;
    soundOn = on;
    emit();
}

export function reportVisibility(c: Candidate) {
    if (c.ratio <= 0) cands.delete(c.id); else cands.set(c.id, c);
    const w = pickWinner(cands.values());
    if (w !== winner) { winner = w; emit(); }
}

export function forgetCandidate(id: string) {
    cands.delete(id);
    if (winner === id) { winner = pickWinner(cands.values()); emit(); }
}

let hovered: string | null = null;
export const currentHovered = () => hovered;
export function setHovered(id: string) {
    if (hovered === id) return;
    hovered = id;
    emit();
}
export function clearHovered(id: string) {
    if (hovered !== id) return;
    hovered = null;
    emit();
}

export const canHover = () =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

export const prefersReducedMotion = () =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
