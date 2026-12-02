import { normHandle } from '@/lib/norm-handle';
import { displayNameRefusal } from '@/lib/lookalike-handles';

const MAX = 40;

export function cleanDisplayName(raw: string | null | undefined, handle?: string | null): string | null {
    if (typeof raw !== 'string') return null;
    const name = raw.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX).trim();
    if (!name) return null;
    if (/^[$@]/.test(name)) return null;
    if (handle && name === normHandle(handle)) return null;
    if (handle && displayNameRefusal(name, handle)) return null;
    return name;
}

export interface PersonLabel {
    primary: string;
    secondary: string | null;
}

export function personLabel(handle: string, displayName: string | null | undefined, sigil: '$' | '@' = '@'): PersonLabel {
    const h = `${sigil}${handle}`;
    const name = cleanDisplayName(displayName, handle);
    return name ? { primary: name, secondary: h } : { primary: h, secondary: null };
}
