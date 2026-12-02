import { profileHref } from '@/lib/profile-href';

export const KEY_PAGE_PREFIX = '/k';

export function isPostingAddress(s: string | null | undefined): s is string {
    return typeof s === 'string' && /^1[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(s);
}

export function keyHref(address: string): string {
    return `${KEY_PAGE_PREFIX}/${encodeURIComponent(address)}`;
}

export function authorHref(author: { handle?: string | null; address?: string | null }): string | null {
    if (author.handle) return profileHref(author.handle);
    return isPostingAddress(author.address) ? keyHref(author.address) : null;
}
