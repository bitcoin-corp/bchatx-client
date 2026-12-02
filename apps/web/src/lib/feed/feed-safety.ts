import { languageOf, type Language } from './language';
import type { FeedPost } from './post';

/** Posts hidden in every client. bChatX's server applies its own takedown list; this client adds none. */
export const STATIC_HIDDEN_TXIDS: readonly string[] = [];

export const MASK = '•••';

export const isExternal = (p: Pick<FeedPost, 'source'>): boolean => p.source !== 'bchat';

export const applyTwetchSwitch = <P extends Pick<FeedPost, 'source'>>(posts: P[], showTwetch: boolean): P[] =>
    showTwetch ? posts : posts.filter((p) => p.source !== 'twetch');

export function hiddenSet(extra: Iterable<string> = []): Set<string> {
    const s = new Set<string>(STATIC_HIDDEN_TXIDS);
    for (const t of extra) s.add(String(t).toLowerCase());
    return s;
}

export function maskStrong(text: string): string {
    return text.replace(/\S+/g, (w) => {
        const l = languageOf(w);
        if (l !== 'strong' && l !== 'slur') return w;
        const m = w.match(/^([("'“‘[]*)(.*?)([)"'”’\].,!?:;]*)$/);
        return m ? `${m[1]}${MASK}${m[3]}` : MASK;
    });
}

export type ScreenResult<P> = { posts: P[]; dropped: number; masked: number };

export function screenExternal<P extends FeedPost>(posts: P[]): ScreenResult<P & { language?: Language }> {
    const out: (P & { language?: Language })[] = [];
    let dropped = 0;
    let masked = 0;
    for (const p of posts) {
        if (!isExternal(p)) { out.push(p); continue; }
        const lang = languageOf(p.text);
        if (lang === 'slur') { dropped++; continue; }
        if (lang === 'strong') {
            const text = maskStrong(p.text);
            masked++;
            out.push({ ...p, text, language: languageOf(text) });
            continue;
        }
        out.push(p);
    }
    return { posts: out, dropped, masked };
}

