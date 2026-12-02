'use client';

import type { PostImage } from './script';

const PENDING = (txid: string) => `bchatx.paidKey.${txid}`;

export function pendingPostKey(txid: string): string | null {
    try { return localStorage.getItem(PENDING(txid)); } catch { return null; }
}

export async function escrowPostKey(txid: string, key: string, tries = 6): Promise<{ ok: true } | { ok: false; error: string }> {
    try { localStorage.setItem(PENDING(txid), key); } catch {  }
    let error = 'Could not reach bChatX.';
    for (let i = 0; i < tries; i++) {
        if (i) await new Promise((r) => setTimeout(r, 4000));
        const r = await fetch('/api/feed/paid/escrow', {
            method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txid, key }),
        }).catch(() => null);
        const b = r ? await r.json().catch(() => ({})) as { error?: string; retry?: boolean } : {};
        if (r?.ok) {
            try { localStorage.removeItem(PENDING(txid)); } catch {  }
            return { ok: true };
        }
        error = b.error ?? `HTTP ${r?.status ?? 'error'}`;
        if (r && !(b.retry || r.status >= 500)) break;
    }
    return { ok: false, error };
}

export async function blurredPreview(src: string, width = 320): Promise<PostImage | null> {
    try {
        const img = new Image();
        img.src = src;
        await img.decode();
        const w = Math.min(width, img.naturalWidth || width);
        const h = Math.max(1, Math.round(((img.naturalHeight || w) / (img.naturalWidth || w)) * w));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        const tw = Math.max(4, Math.round(w / 16));
        const th = Math.max(4, Math.round(h / 16));
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, 0, 0, tw, th);
        ctx.filter = 'blur(12px)';
        ctx.drawImage(canvas, 0, 0, tw, th, -16, -16, w + 32, h + 32);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.6));
        if (!blob) return null;
        return { bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), mime: 'image/jpeg', filename: 'preview.jpg' };
    } catch {
        return null;
    }
}
