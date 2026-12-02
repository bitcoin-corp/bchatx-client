export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareNav {
    share?: (data: { url: string; title?: string }) => Promise<void>;
    clipboard?: { writeText: (text: string) => Promise<void> };
}

export function absoluteUrl(href: string, origin: string): string {
    try { return new URL(href, origin).toString(); } catch { return href; }
}

export function prefersShareSheet(): boolean {
    try { return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; } catch { return false; }
}

export async function shareOrCopy(
    link: { url: string; title?: string },
    opts: { sheet?: boolean; nav?: ShareNav } = {},
): Promise<ShareOutcome> {
    const nav = opts.nav ?? (typeof navigator !== 'undefined' ? (navigator as unknown as ShareNav) : undefined);
    const sheet = opts.sheet ?? prefersShareSheet();
    if (!nav) return 'failed';
    if (sheet && typeof nav.share === 'function') {
        try {
            await nav.share(link.title ? { url: link.url, title: link.title } : { url: link.url });
            return 'shared';
        } catch (e) {
            if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
        }
    }
    try {
        if (!nav.clipboard?.writeText) return 'failed';
        await nav.clipboard.writeText(link.url);
        return 'copied';
    } catch {
        return 'failed';
    }
}
