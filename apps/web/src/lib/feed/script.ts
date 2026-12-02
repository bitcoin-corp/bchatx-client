import { BigNumber, BSM, OP, PrivateKey, PublicKey, Script, Signature, Utils } from '@bsv/sdk';
import { kindOf, refToOutpoint } from './media';
import { FEED_APP } from './sources';

export const B_PREFIX = '19HxigV4QyBv3tHpQVcUEQyq1pzZVdoAut';
export const MAP_PREFIX = '1PuQa7K62MiKCtssSLKy1kh56WWU7MtUR5';
export const AIP_PREFIX = '15PciHG22SNLQJXMoSUaWVi7WSqc7hCfva';
export const MAX_POST_CHARS = 2000;
export const MAX_PLUS_POST_CHARS = 10_000;
export const MAX_INLINE_IMAGE_BYTES = 250 * 1024;
export const MAX_INLINE_AV_BYTES = 100 * 1024;
export const MAX_INLINE_VIDEO_BYTES = 10_000_000;
export const MAX_POSTER_BYTES = 48 * 1024;
export const POST_VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export const MAX_POST_IMAGES = 4;
export const MAX_INLINE_TOTAL_BYTES = 10_500_000;
export const POST_OVERHEAD_BYTES = 450;

const { toArray } = Utils;
const PIPE = 0x7c;

export type PostImage = { bytes: number[]; mime: string; filename?: string };
export type PostInput = {
    text: string;
    image?: PostImage | null;
    media?: PostImage[];
    refs?: { outpoint: string; mime: string }[];
    replyTo?: string | null;
    replyUrl?: string | null;
    quote?: string | null;
    app?: string;
    threadId?: string | null;
    origin?: PostOrigin | null;
    reveal?: string | null;
    locked?: { priceCents: number; envelope: number[] } | null;
    board?: string | null;
};

export const BOARD_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/;
export const isBoardSlug = (b: unknown): b is string => typeof b === 'string' && BOARD_SLUG_RE.test(b) && !b.includes('--');

export const LOCKED_MIME = 'application/x.bchatx-locked';
export const MAX_LOCKED_ENVELOPE_BYTES = 900_000;

export type PostOrigin = { source: 'x'; id: string; at: string; url: string };
const isOrigin = (o: PostOrigin) =>
    o.source === 'x' && /^\d{1,25}$/.test(o.id) && !Number.isNaN(Date.parse(o.at)) && /^\d{4}-\d\d-\d\dT/.test(o.at)
    && /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{1,25}$/.test(o.url);

const pushStr = (s: Script, v: string) => s.writeBin(toArray(v, 'utf8'));

const writeMap = (s: Script, kv: [string, string][], app: string) => {
    s.writeBin([PIPE]);
    pushStr(s, MAP_PREFIX);
    pushStr(s, 'SET');
    for (const [k, v] of [['app', app] as [string, string], ...kv]) {
        pushStr(s, k);
        pushStr(s, v);
    }
};

const opReturn = () => new Script().writeOpCode(OP.OP_FALSE).writeOpCode(OP.OP_RETURN);

export const isThreadId = (t: string | null | undefined): t is string =>
    !!t && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t);
export const isTxid = (t: string | null | undefined): t is string => !!t && /^[0-9a-f]{64}$/i.test(t);
const isHttpsUrl = (u: string | null | undefined): u is string => {
    if (!u || u.length > 500) return false;
    try { return new URL(u).protocol === 'https:'; } catch { return false; }
};

export const inlineParts = (p: PostInput): PostImage[] => [...(p.image ? [p.image] : []), ...(p.media ?? [])];

export function validatePost(p: PostInput, maxChars: number = MAX_POST_CHARS): string | null {
    const limit = Math.min(Math.max(maxChars, MAX_POST_CHARS), MAX_PLUS_POST_CHARS);
    const text = p.text.trim();
    const parts = inlineParts(p);
    const refs = p.refs ?? [];
    if (!text && !parts.length && !refs.length) return 'Write something first.';
    if (text.length > limit) return `Keep it under ${limit} characters.`;
    let images = 0;
    let videos = 0;
    let total = 0;
    for (const m of parts) {
        const kind = kindOf(m.mime);
        total += m.bytes.length;
        if (kind === 'image' || /^image\//i.test(m.mime)) {
            if (!/^image\/(jpeg|png|gif|webp)$/i.test(m.mime)) return 'Images must be JPEG, PNG, GIF or WebP.';
            if (m.bytes.length > MAX_INLINE_IMAGE_BYTES) return 'That image is too large to post, even after shrinking.';
            if (++images > MAX_POST_IMAGES) return `Up to ${MAX_POST_IMAGES} images per post.`;
        } else if (kind === 'video') {
            if (m.bytes.length > MAX_INLINE_VIDEO_BYTES) return `Videos can be up to ${Math.round(MAX_INLINE_VIDEO_BYTES / 1_000_000)} MB. Share a YouTube link for longer ones.`;
            if (++videos > 1) return 'One video per post.';
        } else if (kind === 'audio') {
            if (m.bytes.length > MAX_INLINE_AV_BYTES) return 'That file is too large to post inline.';
        } else return 'That file type cannot be posted.';
    }
    if (total > MAX_INLINE_TOTAL_BYTES) return 'Too much media for one post. Remove something.';
    if (refs.length > 4) return 'Up to 4 videos or audio files per post.';
    for (const r of refs) if (!refToOutpoint(r.outpoint) || !kindOf(r.mime)) return 'That media reference is not valid.';
    if (p.replyTo != null && !isTxid(p.replyTo)) return 'That post id is not valid.';
    if (p.replyUrl != null && !isHttpsUrl(p.replyUrl)) return 'That link is not valid.';
    if (p.quote != null && !isTxid(p.quote)) return 'That post id is not valid.';
    if (p.threadId != null && !isThreadId(p.threadId)) return 'That thread id is not valid.';
    if (p.origin != null && !isOrigin(p.origin)) return 'That imported post’s origin is not valid.';
    if (p.reveal != null && !/^[0-9a-f]{64}:\d{1,6}$/.test(p.reveal)) return 'That private record id is not valid.';
    if (p.board != null && !isBoardSlug(p.board)) return 'That board name is not valid.';
    if (p.locked != null) {
        const c = p.locked.priceCents;
        if (!Number.isInteger(c) || c < 1 || c > 10_000) return 'Pick a price from 1¢ to $100.';
        if (!Array.isArray(p.locked.envelope) || p.locked.envelope.length < 33) return 'The locked part is missing.';
        if (p.locked.envelope.length > MAX_LOCKED_ENVELOPE_BYTES) return 'Too much in the locked part. Remove some media.';
        if (!text) return 'Write a free teaser line for readers.';
        if (p.replyTo || p.replyUrl) return 'Replies cannot be locked.';
    }
    return null;
}

export function buildPostScript(p: PostInput, maxChars: number = MAX_POST_CHARS): Script {
    const err = validatePost(p, maxChars);
    if (err) throw new Error(err);
    const s = opReturn();
    const refs = (p.refs ?? []).map((r) => ({ outpoint: refToOutpoint(r.outpoint)!, mime: r.mime.toLowerCase() }));
    const text = [p.text.trim(), ...refs.map((r) => `https://ordfs.network/${r.outpoint}`)].filter(Boolean).join('\n');
    let first = true;
    const parts = inlineParts(p);
    const video = parts.find((m) => kindOf(m.mime) === 'video') ?? null;
    if (video) {
        pushStr(s, B_PREFIX);
        s.writeBin(video.bytes);
        pushStr(s, video.mime);
        pushStr(s, 'binary');
        pushStr(s, video.filename || 'video');
        first = false;
    }
    if (text) {
        if (!first) s.writeBin([PIPE]);
        pushStr(s, B_PREFIX);
        pushStr(s, text);
        pushStr(s, 'text/markdown');
        pushStr(s, 'UTF-8');
        first = false;
    }
    for (const m of parts) {
        if (m === video) continue;
        if (!first) s.writeBin([PIPE]);
        first = false;
        pushStr(s, B_PREFIX);
        s.writeBin(m.bytes);
        pushStr(s, m.mime);
        pushStr(s, 'binary');
        pushStr(s, m.filename || 'image');
    }
    if (p.locked) {
        if (!first) s.writeBin([PIPE]);
        first = false;
        pushStr(s, B_PREFIX);
        s.writeBin(p.locked.envelope);
        pushStr(s, LOCKED_MIME);
        pushStr(s, 'binary');
        pushStr(s, 'locked.bin');
    }
    const kv: [string, string][] = [['type', 'post']];
    if (p.locked) kv.push(['locked', '1'], ['price_cents', String(p.locked.priceCents)]);
    refs.forEach((r, i) => kv.push([`media_${i}`, `${r.outpoint}|${r.mime}`]));
    if (p.replyTo) kv.push(['context', 'tx'], ['tx', p.replyTo.toLowerCase()]);
    else if (p.replyUrl) kv.push(['context', 'url'], ['url', p.replyUrl]);
    if (p.quote) kv.push(['quote', p.quote.toLowerCase()]);
    if (p.replyTo && p.threadId) kv.push(['treechat_thread_id', p.threadId.toLowerCase()]);
    if (p.origin) kv.push(['source', p.origin.source], ['source_id', p.origin.id], ['source_at', p.origin.at], ['source_url', p.origin.url]);
    if (p.reveal) kv.push(['reveal', p.reveal]);
    if (p.board) kv.push(['board', p.board]);
    writeMap(s, kv, p.app ?? FEED_APP);
    return s;
}

export function buildLikeScript(txid: string, app = FEED_APP, unlike = false): Script {
    if (!isTxid(txid)) throw new Error('That post id is not valid.');
    const s = opReturn();
    s.writeBin(toArray(MAP_PREFIX, 'utf8'));
    pushStr(s, 'SET');
    for (const [k, v] of [['app', app], ['type', unlike ? 'unlike' : 'like'], ['tx', txid.toLowerCase()]]) {
        pushStr(s, k);
        pushStr(s, v);
    }
    return s;
}

export function buildHideScript(txid: string, unhide = false, app = FEED_APP): Script {
    if (!isTxid(txid)) throw new Error('That post id is not valid.');
    const s = opReturn();
    pushStr(s, MAP_PREFIX);
    pushStr(s, 'SET');
    for (const [k, v] of [['app', app], ['type', unhide ? 'unhide' : 'hide'], ['v', '2'], ['context', 'tx'], ['tx', txid.toLowerCase()]]) {
        pushStr(s, k);
        pushStr(s, v);
    }
    return s;
}

export const estimatePostFee = (scriptBytes: number, satsPerKb: number): number =>
    Math.max(1, Math.ceil(((scriptBytes + POST_OVERHEAD_BYTES) * Math.max(satsPerKb, 1)) / 1000));

export function aipMessage(lockingScript: Script): number[] {
    lockingScript = expandOpReturn(lockingScript);
    const buf: number[] = [];
    let found = false;
    let content = false;
    for (const c of lockingScript.chunks) {
        if (c.op === OP.OP_RETURN) { buf.push(OP.OP_RETURN); found = true; continue; }
        if (!found) continue;
        if (c.data != null && c.data.length > 0) { buf.push(...c.data); content = true; }
    }
    if (content) buf.push(PIPE);
    return buf;
}

export function expandOpReturn(script: Script): Script {
    const ret = script.chunks.findIndex((c) => c.op === OP.OP_RETURN);
    if (ret < 0 || !script.chunks[ret].data?.length) return script;
    const head = script.chunks.slice(0, ret).concat([{ op: OP.OP_RETURN }]);
    return new Script(head.concat(Script.fromBinary(script.chunks[ret].data!).chunks));
}

export function appendAip(lockingScript: Script, address: string, signature: number[]): Script {
    const out = new Script(lockingScript.chunks.slice());
    out.writeBin([PIPE]);
    pushStr(out, AIP_PREFIX);
    pushStr(out, 'BITCOIN_ECDSA');
    pushStr(out, address);
    out.writeBin(signature);
    return out;
}

export interface HashSigner {
    signHash(hash: number[]): Promise<number[]>;
    publicKey(): Promise<string>;
}

export async function aipSignWith(lockingScript: Script, signer: HashSigner): Promise<Script> {
    const hash = BSM.magicHash(aipMessage(lockingScript));
    const der = await signer.signHash(hash);
    const pub = PublicKey.fromString(await signer.publicKey());
    const sig = Signature.fromDER(der);
    const recovery = sig.CalculateRecoveryFactor(pub, new BigNumber(hash));
    return appendAip(lockingScript, pub.toAddress(), sig.toCompact(recovery, true) as number[]);
}

export function aipSignWithKey(lockingScript: Script, key: PrivateKey): Script {
    const msg = aipMessage(lockingScript);
    const sig = BSM.sign(msg, key, 'raw') as Signature;
    const pub = key.toPublicKey();
    const recovery = sig.CalculateRecoveryFactor(pub, new BigNumber(BSM.magicHash(msg)));
    return appendAip(lockingScript, pub.toAddress(), sig.toCompact(recovery, true) as number[]);
}

export function verifyAip(signed: Script): boolean {
    const d = decodeScript(signed);
    if (!d?.aip) return false;
    const chunks = expandOpReturn(signed).chunks;
    const idx = chunks.findIndex((c, i) => i > 0 && c.data && Utils.toUTF8(c.data) === AIP_PREFIX);
    if (idx < 1) return false;
    const content = new Script(chunks.slice(0, idx - 1));
    try {
        const msg = aipMessage(content);
        const hash = new BigNumber(BSM.magicHash(msg));
        const sig = Signature.fromCompact(d.aip.signature);
        for (let r = 0; r < 4; r++) {
            try {
                const pub = sig.RecoverPublicKey(r, hash);
                if (pub.toAddress() === d.aip.address && BSM.verify(msg, sig, pub)) return true;
            } catch {  }
        }
        return false;
    } catch {
        return false;
    }
}

export type DecodedB = { content: number[]; mime: string; encoding: string; filename?: string };
export type Decoded = { B: DecodedB[]; MAP: Record<string, string>; aip: { address: string; signature: number[] } | null };

export function decodeScript(script: Script): Decoded | null {
    const chunks = script.chunks;
    const ret = chunks.findIndex((c) => c.op === OP.OP_RETURN);
    if (ret < 0) return null;
    const tail = chunks[ret].data?.length ? Script.fromBinary(chunks[ret].data!).chunks : chunks.slice(ret + 1);
    const parts: number[][][] = [[]];
    for (const c of tail) {
        const d = c.data ?? [];
        if (d.length === 1 && d[0] === PIPE) parts.push([]);
        else parts[parts.length - 1].push(d);
    }
    const str = (d: number[]) => Utils.toUTF8(d);
    const out: Decoded = { B: [], MAP: {}, aip: null };
    for (const p of parts) {
        if (!p.length) continue;
        const prefix = str(p[0]);
        if (prefix === B_PREFIX && p.length >= 4) {
            out.B.push({ content: p[1], mime: str(p[2]), encoding: str(p[3]), ...(p[4] ? { filename: str(p[4]) } : {}) });
        } else if (prefix === MAP_PREFIX && p[1] && str(p[1]) === 'SET') {
            for (let i = 2; i + 1 < p.length; i += 2) out.MAP[str(p[i])] = str(p[i + 1]);
        } else if (prefix === AIP_PREFIX && p.length >= 4) {
            out.aip = { address: str(p[2]), signature: p[3] };
        }
    }
    return out;
}

export function postTextOf(d: Decoded): string {
    const b = d.B.find((x) => /^text\//i.test(x.mime));
    return b ? Utils.toUTF8(b.content).trim() : '';
}

export const authorBindingMessage = (handle: string, txid: string) =>
    `bChat feed author ${handle.trim().toLowerCase()} ${txid.toLowerCase()}`;

export function verifyAuthorBinding(handle: string, txid: string, address: string, signatureB64: unknown): boolean {
    if (typeof signatureB64 !== 'string' || signatureB64.length > 200 || !address) return false;
    try {
        const msg = Utils.toArray(authorBindingMessage(handle, txid), 'utf8');
        const sig = Signature.fromCompact(signatureB64, 'base64');
        const hash = new BigNumber(BSM.magicHash(msg));
        for (let r = 0; r < 4; r++) {
            try {
                const pub = sig.RecoverPublicKey(r, hash);
                if (pub.toAddress() === address && BSM.verify(msg, sig, pub)) return true;
            } catch {  }
        }
    } catch {  }
    return false;
}
