export function bavatarSrc(name: string | null | undefined, ext: 'svg' | 'png' = 'svg'): string | null {
    const n = String(name ?? '').toLowerCase().replace(/^[$@]/, '').replace(/@.*$/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 40);
    return n ? `/api/bavatar/${encodeURIComponent(n)}.${ext}` : null;
}
