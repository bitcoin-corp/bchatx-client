import LISTS from './language-lists.json';

export type Language = 'slur' | 'strong' | null;

type Lists = {
    slurs: string[]; slurPhrases: string[]; slurStems: string[];
    strong: string[]; strongStems: string[]; allowlist: string[]; allowPhrases: string[];
};
const L = LISTS as unknown as Lists;

const collapse = (s: string) => s.replace(/(.)\1+/g, '$1');
const SLUR = new Set(L.slurs);
const SLUR_C = new Set(L.slurs.map(collapse));
const STRONG = new Set(L.strong);
const STRONG_C = new Set(L.strong.map(collapse));
const ALLOW = new Set(L.allowlist);
const ALLOW_BY_LEN = [...L.allowlist].sort((a, b) => b.length - a.length);
const SLUR_STEMS = L.slurStems.map(collapse);
const STRONG_STEMS = L.strongStems.map(collapse);
const STEM_TAIL = /^(?:|s|es|z|ed|er|ers|ing|in|y|ty|ter|ters|ting|head|heads|face|hole|holes|wit|wits|bag|bags|stain|storm|show|post|posting|lover|lovers)$/;
const ALLOW_PHRASES = L.allowPhrases.map((p) => new RegExp(`(?<![a-z0-9])${p.split(' ').join('[^a-z0-9]+')}(?![a-z0-9])`, 'g'));
const SUFFIX = /(?:es|s|z)$/;

const LEET: Record<string, string> = {
    '0': 'o', '1': 'i', '6': 'g', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '9': 'g', '8': 'b', '+': 't', '€': 'e', '£': 'l',
};
const CONFUSABLE: Record<string, string> = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'к': 'k', 'н': 'h', 'т': 't', 'м': 'm', 'в': 'b', 'ѕ': 's', 'ј': 'j', 'ο': 'o', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'τ': 't',
};

function fold(text: string): string {
    return text
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[­​-‏⁠﻿]/g, '')
        .toLowerCase()
        .replace(/[Ͱ-ӿ]/g, (c) => CONFUSABLE[c] ?? c);
}

const leet = (w: string, one = 'i') => w.replace(/[013456789!|@$+€£]/g, (c) => (c === '1' ? one : LEET[c] ?? c));
const letters = (w: string) => w.replace(/[^a-z]/g, '');

function withoutAllowed(tok: string): string {
    let t = tok;
    for (const a of ALLOW_BY_LEN) if (t.includes(a)) t = t.split(a).join(' ');
    return t;
}

function stemHit(tok: string, stems: string[]): boolean {
    for (const part of withoutAllowed(tok).split(' ')) {
        if (!part) continue;
        const c = collapse(part);
        for (const s of stems) {
            let i = c.indexOf(s);
            while (i >= 0) {
                if (i === 0 || STEM_TAIL.test(c.slice(i + s.length))) return true;
                i = c.indexOf(s, i + 1);
            }
        }
    }
    return false;
}

function wholeHit(tok: string, exact: Set<string>, collapsed: Set<string>): boolean {
    const vs = [tok, tok.replace(/s$/, ''), tok.replace(SUFFIX, '')];
    if (vs.some((v) => ALLOW.has(v))) return false;
    return vs.some((v) => !!v && (exact.has(v) || collapsed.has(collapse(v))));
}

function wildcardHit(raw: string, words: Set<string>): boolean {
    const w = raw.replace(/^[^a-z0-9*]+|[^a-z0-9*]+$/g, '');
    if (!/[a-z0-9]\*+[a-z0-9]?/.test(w)) return false;
    const pat = leet(w).replace(/[^a-z*]/g, '');
    if (pat.replace(/\*/g, '').length < 2) return false;
    const re = new RegExp(`^${pat.replace(/\*/g, '[a-z]')}(?:es|s|z)?$`);
    for (const word of words) if (re.test(word)) return true;
    return false;
}

function tokenVariants(raw: string): string[] {
    const out = new Set<string>();
    const trimmed = raw.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
    for (const w of [raw, trimmed]) {
        out.add(letters(leet(w)));
        if (w.includes('1')) out.add(letters(leet(w, 'l')));
    }
    for (const part of raw.split(/[^a-z0-9]+/)) if (part) out.add(letters(leet(part)));
    out.delete('');
    return [...out];
}

function classify(text: string): Language {
    let flat = ` ${fold(text).split(/\s+/).filter(Boolean).join(' ')} `;
    const phraseFlat = ` ${flat.replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()} `;
    for (const re of ALLOW_PHRASES) flat = flat.replace(re, ' ');
    const raws = flat.split(' ').filter(Boolean);
    if (L.slurPhrases.some((p) => phraseFlat.includes(` ${p} `))) return 'slur';

    const toks: string[] = [];
    let run = '';
    for (const r of raws) {
        const v = letters(leet(r));
        if (v.length === 1) { run += v; continue; }
        if (run.length >= 3) toks.push(run);
        run = '';
        toks.push(...tokenVariants(r));
    }
    if (run.length >= 3) toks.push(run);

    let strong = false;
    for (const t of toks) {
        if (ALLOW.has(t)) continue;
        if (wholeHit(t, SLUR, SLUR_C) || stemHit(t, SLUR_STEMS)) return 'slur';
        if (!strong && (wholeHit(t, STRONG, STRONG_C) || stemHit(t, STRONG_STEMS))) strong = true;
    }
    for (const r of raws) {
        if (wildcardHit(r, SLUR)) return 'slur';
        if (!strong && wildcardHit(r, STRONG)) strong = true;
    }
    return strong ? 'strong' : null;
}

const CACHE_MAX = 5000;
const cache = new Map<string, Language>();

export function languageOf(text: string | null | undefined): Language {
    if (!text || !text.trim()) return null;
    const hit = cache.get(text);
    if (hit !== undefined) return hit;
    const v = classify(text.slice(0, 10_000));
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(text, v);
    return v;
}

export function worstLanguage(...xs: Language[]): Language {
    return xs.includes('slur') ? 'slur' : xs.includes('strong') ? 'strong' : null;
}

export const isSlur = (text: string | null | undefined): boolean => languageOf(text) === 'slur';

export const HIDDEN_NAME = 'Hidden name';
export const safeName = (name: string): string => (isSlur(name) ? HIDDEN_NAME : name);

export const FILTER_NOTE = 'Filters only change what you see. Nothing is deleted: posts stay on-chain and readable in any app.';

export type LanguageView = 'show' | 'blur' | 'hide-final';

export function languageView(lang: Language, opts: { store?: boolean; filterStrong?: boolean } = {}): LanguageView {
    if (lang === 'slur') return opts.store ? 'hide-final' : 'blur';
    if (lang === 'strong') return opts.store || opts.filterStrong ? 'blur' : 'show';
    return 'show';
}

export function nameView(name: string | null | undefined, opts: { store?: boolean } = {}): 'show' | 'blur' | 'hidden' {
    if (!isSlur(name)) return 'show';
    return opts.store ? 'hidden' : 'blur';
}
