'use client';

import { useState } from 'react';
import { authorKeys } from '@/lib/feed/timeline';
import { authorSigningAddress } from '@/lib/feed/author-hides';
import { buildHideScript } from '@/lib/feed/script';
import { useFeedPublisher } from '@/components/feed/useFeedPublisher';
import { isSlur } from '@/lib/feed/language';
import { REPORT_REASONS } from '@/lib/report-reasons';
import type { FeedPost } from '@/lib/feed/post';
import type { FeedViewer } from '@/components/feed/useFeedViewer';
import { bookmarkSnapshot, folderTabs, normalizeFolder, ALL_TAB } from '@/lib/bookmark-folders';

const REASON_LABELS: Record<string, string> = {
    spam: 'Spam', harassment: 'Harassment or bullying', hate: 'Hate', sexual: 'Sexual content',
    violence: 'Violence or threats', self_harm: 'Self-harm', illegal: 'Illegal content', scam: 'Scam or fraud',
    impersonation: 'Impersonation', other: 'Something else',
};

export default function PostMenu({ post, viewer, onDone }: { post: FeedPost; viewer: FeedViewer; onDone?: (msg: string) => void }) {
    const [open, setOpen] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [folders, setFolders] = useState<string[] | null>(null);
    const [foldersOn, setFoldersOn] = useState(true);
    const [newFolder, setNewFolder] = useState('');
    const [msg, setMsg] = useState('');
    const key = authorKeys(post)[0] ?? null;
    const mine = !!viewer.me && !!post.author.handle && post.author.handle.toLowerCase() === viewer.me.toLowerCase()
        && !!authorSigningAddress(post);
    const { publish, walletModal } = useFeedPublisher(viewer.me);
    const name = isSlur(post.author.name) ? 'this author' : post.author.name;

    const say = (m: string) => { setMsg(m); onDone?.(m); };

    const report = async (reason: string) => {
        const res = await fetch('/api/bitsign/report', {
            method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ kind: 'feed_post', target: post.txid, reason, content: post.text.slice(0, 8000), source: `feed:${post.source}` }),
        }).catch(() => null);
        setReporting(false);
        setOpen(false);
        if (!res?.ok) return say('Could not send the report. Try again.');
        viewer.hideLocal(post.txid);
        say('Reported. Thanks — we review reports within 24 hours.');
    };

    const muteOrBlock = async (kind: 'mute' | 'block') => {
        setOpen(false);
        if (!viewer.me) return say('Sign in to mute or block.');
        if (!key) return say('This author cannot be muted.');
        const err = await viewer.mute(key, kind, post.txid);
        say(err || (kind === 'block' ? `Blocked ${name}.` : `Muted ${name}.`));
    };

    const startSave = async () => {
        if (!viewer.me) { setOpen(false); return say('Sign in to bookmark.'); }
        setSaving(true);
        const d = await fetch('/api/bitsign/me/bookmarks', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const items = Array.isArray(d?.bookmarks) ? (d.bookmarks as { folder?: string }[]) : [];
        setFoldersOn(d?.folders !== false);
        setFolders(folderTabs(items).filter((t) => t.name !== ALL_TAB).map((t) => t.name));
    };
    const save = async (folderRaw: string) => {
        const folder = normalizeFolder(folderRaw);
        setSaving(false);
        setOpen(false);
        setNewFolder('');
        const res = await fetch('/api/bitsign/me/bookmarks', {
            method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ post: bookmarkSnapshot(post), folder }),
        }).catch(() => null);
        if (!res?.ok) return say(((await res?.json().catch(() => null)) as { error?: string } | null)?.error || 'Could not save the bookmark.');
        say(folder ? `Bookmarked to ${folder}.` : 'Bookmarked.');
    };

    const hideMine = async () => {
        setOpen(false);
        if (!(await viewer.ensureTerms())) return;
        try {
            const done = await publish(() => buildHideScript(post.txid), 'bChat hide my post');
            if (!done) return;
            viewer.hideLocal(post.txid);
            say('Hidden. Open Feed apps drop it once they see your signed request.');
        } catch (e) {
            say(e instanceof Error ? e.message : 'Could not hide that post.');
        }
    };

    return (
        <span className="relative" onClick={(e) => e.stopPropagation()}>
            {walletModal}
            <button onClick={() => { setOpen((o) => !o); setSaving(false); setReporting(false); }} aria-label="More" aria-haspopup="menu" aria-expanded={open}
                className="rounded-full px-1.5 text-[15px] leading-none text-zinc-500 hover:bg-zinc-900 hover:text-white">⋯</button>
            {open && (
                <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-left shadow-xl">
                    {saving ? (
                        <>
                            <p className="px-3 pt-2 text-[11px] uppercase tracking-wide text-zinc-500">Save to</p>
                            <button role="menuitem" onClick={() => void save('')} className="block w-full px-3 py-1.5 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">Bookmarks (no folder)</button>
                            {folders === null && <p className="px-3 py-1.5 text-[12px] text-zinc-500">Loading folders…</p>}
                            {foldersOn && (folders ?? []).map((f) => (
                                <button key={f} role="menuitem" onClick={() => void save(f)} className="block w-full overflow-hidden text-ellipsis whitespace-nowrap px-3 py-1.5 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">{f}</button>
                            ))}
                            {foldersOn ? (
                                <form className="flex gap-1 border-t border-zinc-800 p-2" onSubmit={(e) => { e.preventDefault(); if (normalizeFolder(newFolder)) void save(newFolder); }}>
                                    <input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} maxLength={32} placeholder="New folder" aria-label="New folder name"
                                        className="min-w-0 flex-1 rounded-md border border-zinc-800 bg-black px-2 py-1 text-[13px] text-white outline-none focus:border-zinc-600" />
                                    <button type="submit" disabled={!normalizeFolder(newFolder)} className="rounded-md bg-zinc-800 px-2 text-[12px] font-semibold text-white disabled:opacity-40">Save</button>
                                </form>
                            ) : <p className="px-3 py-1.5 text-[11px] text-zinc-500">Folders are not switched on yet.</p>}
                        </>
                    ) : !reporting ? (
                        <>
                            <button role="menuitem" onClick={() => void startSave()} className="block w-full px-3 py-2 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">Bookmark…</button>
                            {mine && <button role="menuitem" onClick={() => void hideMine()} className="block w-full px-3 py-2 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">Hide my post</button>}
                            <button role="menuitem" onClick={() => setReporting(true)} className="block w-full px-3 py-2 text-left text-[13px] text-red-400 hover:bg-zinc-900">Report post</button>
                            <button role="menuitem" onClick={() => void muteOrBlock('mute')} className="block w-full px-3 py-2 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">Mute {name}</button>
                            <button role="menuitem" onClick={() => void muteOrBlock('block')} className="block w-full px-3 py-2 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">Block {name}</button>
                        </>
                    ) : (
                        <>
                            <p className="px-3 pt-2 text-[11px] uppercase tracking-wide text-zinc-500">Why?</p>
                            {REPORT_REASONS.map((r) => (
                                <button key={r} role="menuitem" onClick={() => void report(r)} className="block w-full px-3 py-1.5 text-left text-[13px] text-zinc-200 hover:bg-zinc-900">
                                    {REASON_LABELS[r] ?? r}
                                </button>
                            ))}
                        </>
                    )}
                </div>
            )}
            {msg && !open && <span className="sr-only" role="status">{msg}</span>}
        </span>
    );
}
