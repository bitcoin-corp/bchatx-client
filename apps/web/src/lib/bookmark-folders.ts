export const FOLDER_MAX_CHARS = 32;
export const MAX_FOLDERS = 20;
export const ALL_TAB = 'All';

export function normalizeFolder(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const s = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, FOLDER_MAX_CHARS).trim();
    return s.toLowerCase() === ALL_TAB.toLowerCase() ? '' : s;
}

export interface FolderTab { name: string; count: number }

export function folderTabs(items: readonly { folder?: string | null }[]): FolderTab[] {
    const counts = new Map<string, number>();
    for (const b of items) {
        const f = normalizeFolder(b.folder ?? '');
        if (f) counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    const named = [...counts].map(([name, count]) => ({ name, count }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    return [{ name: ALL_TAB, count: items.length }, ...named];
}

export function inFolder<T extends { folder?: string | null }>(items: readonly T[], tab: string): T[] {
    if (!tab || tab === ALL_TAB) return [...items];
    return items.filter((b) => normalizeFolder(b.folder ?? '') === tab);
}

export function canUseFolder(folder: string, existing: readonly string[]): boolean {
    if (!folder) return true;
    if (existing.includes(folder)) return true;
    return new Set(existing.filter(Boolean)).size < MAX_FOLDERS;
}

export function bookmarkSnapshot(post: { txid: string; text?: string; author?: { name?: string; handle?: string | null; avatar?: string | null; address?: string }; at?: number; source?: string }) {
    return {
        txid: post.txid,
        text: (post.text || '').slice(0, 6000),
        author: post.author?.name || post.author?.handle || '',
        handle: post.author?.handle || null,
        avatar: post.author?.avatar || null,
        at: post.at ?? null,
        source: post.source ?? null,
    };
}
