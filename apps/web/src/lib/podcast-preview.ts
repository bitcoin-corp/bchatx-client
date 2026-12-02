export const PREVIEW_SECONDS = 30;
export const OPUS_RATE = 48_000;
export const MAX_INPUT_BYTES = 4 * 1024 * 1024;
export const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;

export function previewWindow(durationSec: number | null): { startSec: number; lengthSec: number } {
    const d = durationSec && durationSec > 0 ? durationSec : 0;
    const startSec = Math.min(60, Math.floor(d * 0.1));
    const lengthSec = d > 0 ? Math.min(PREVIEW_SECONDS, Math.max(1, d - startSec)) : PREVIEW_SECONDS;
    return { startSec, lengthSec };
}

export function previewKind(fileType: unknown, location: unknown): 'ogg' | null {
    const t = typeof fileType === 'string' ? fileType.toLowerCase() : '';
    if (t === 'ogg' || t === 'opus') return 'ogg';
    if (!t && typeof location === 'string' && /\.(ogg|opus)(\?|$)/i.test(location)) return 'ogg';
    return null;
}

const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let r = i << 24;
        for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
        t[i] = r >>> 0;
    }
    return t;
})();

export function oggCrc(bytes: Uint8Array): number {
    let crc = 0;
    for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
    return crc >>> 0;
}

export interface OggPage {
    headerType: number;
    granule: bigint;
    serial: number;
    seq: number;
    segments: number[];
    body: Uint8Array;
}

const ZERO = BigInt(0);
const NO_GRANULE = BigInt('0xffffffffffffffff');
const FLAG_CONTINUED = 0x01;
const FLAG_BOS = 0x02;
const FLAG_EOS = 0x04;

export function writePage(p: OggPage): Uint8Array {
    const head = 27 + p.segments.length;
    const out = new Uint8Array(head + p.body.length);
    const dv = new DataView(out.buffer);
    out.set([0x4f, 0x67, 0x67, 0x53], 0);
    out[4] = 0;
    out[5] = p.headerType;
    dv.setBigUint64(6, p.granule, true);
    dv.setUint32(14, p.serial >>> 0, true);
    dv.setUint32(18, p.seq >>> 0, true);
    dv.setUint32(22, 0, true);
    out[26] = p.segments.length;
    out.set(p.segments, 27);
    out.set(p.body, head);
    dv.setUint32(22, oggCrc(out), true);
    return out;
}

export function readPages(buf: Uint8Array): { pages: OggPage[]; used: number } {
    const pages: OggPage[] = [];
    let at = 0;
    while (buf.length - at >= 27) {
        if (buf[at] !== 0x4f || buf[at + 1] !== 0x67 || buf[at + 2] !== 0x67 || buf[at + 3] !== 0x53 || buf[at + 4] !== 0) {
            throw new Error('not an Ogg stream');
        }
        const nseg = buf[at + 26];
        if (buf.length - at < 27 + nseg) break;
        const segments = Array.from(buf.subarray(at + 27, at + 27 + nseg));
        const bodyLen = segments.reduce((a, b) => a + b, 0);
        const total = 27 + nseg + bodyLen;
        if (buf.length - at < total) break;
        const dv = new DataView(buf.buffer, buf.byteOffset + at, total);
        pages.push({
            headerType: buf[at + 5],
            granule: dv.getBigUint64(6, true),
            serial: dv.getUint32(14, true),
            seq: dv.getUint32(18, true),
            segments,
            body: buf.slice(at + 27 + nseg, at + total),
        });
        at += total;
    }
    return { pages, used: at };
}

function dropContinuation(p: OggPage): OggPage | null {
    if (!(p.headerType & FLAG_CONTINUED)) return p;
    let i = 0;
    let bytes = 0;
    while (i < p.segments.length) {
        bytes += p.segments[i];
        if (p.segments[i++] < 255) break;
    }
    if (i === p.segments.length && p.segments[i - 1] === 255) return null;
    return { ...p, headerType: p.headerType & ~FLAG_CONTINUED, segments: p.segments.slice(i), body: p.body.slice(bytes) };
}

export async function* cutOggOpus(input: AsyncIterable<Uint8Array>, win: { startSec: number; lengthSec: number }): AsyncGenerator<Uint8Array> {
    const startG = BigInt(Math.max(0, Math.floor(win.startSec))) * BigInt(OPUS_RATE);
    const endG = startG + BigInt(Math.max(1, Math.floor(win.lengthSec))) * BigInt(OPUS_RATE);
    let pending = new Uint8Array(0);
    let readBytes = 0;
    let written = 0;
    let serial: number | null = null;
    let headers = 0;
    let seq = 0;
    let base: bigint | null = null;
    let inWindow = false;
    let lastSkipped = ZERO;

    const emit = (p: OggPage): Uint8Array => {
        const bytes = writePage({ ...p, serial: serial!, seq: seq++ });
        written += bytes.length;
        return bytes;
    };

    for await (const chunk of input) {
        readBytes += chunk.length;
        if (readBytes > MAX_INPUT_BYTES) return;
        const merged = new Uint8Array(pending.length + chunk.length);
        merged.set(pending, 0);
        merged.set(chunk, pending.length);
        const { pages, used } = readPages(merged);
        pending = merged.slice(used);

        for (const page of pages) {
            if (serial === null) {
                if (!(page.headerType & FLAG_BOS) || !startsWith(page.body, 'OpusHead')) throw new Error('not an Ogg Opus stream');
                serial = page.serial;
            }
            if (page.serial !== serial) continue;

            if (headers < 2) {
                if (headers === 0 || startsWith(page.body, 'OpusTags') || page.granule === ZERO) {
                    yield emit({ ...page, granule: ZERO });
                    if (page.segments.length && page.segments[page.segments.length - 1] < 255) headers++;
                    continue;
                }
                headers = 2;
            }

            const g = page.granule;
            if (!inWindow) {
                if (g === NO_GRANULE || g <= startG) {
                    if (g !== NO_GRANULE) lastSkipped = g;
                    continue;
                }
                inWindow = true;
                base = startG > ZERO ? lastSkipped : ZERO;
                const clean = dropContinuation(page);
                if (!clean) continue;
                const last = g >= endG;
                yield emit({ ...clean, granule: g - base, headerType: last ? clean.headerType | FLAG_EOS : clean.headerType & ~FLAG_EOS });
                if (last || written >= MAX_OUTPUT_BYTES) return;
                continue;
            }

            const last = (g !== NO_GRANULE && g >= endG) || (page.headerType & FLAG_EOS) !== 0;
            const granule = g === NO_GRANULE ? NO_GRANULE : g - base!;
            yield emit({ ...page, granule, headerType: last ? page.headerType | FLAG_EOS : page.headerType & ~FLAG_EOS });
            if (last || written >= MAX_OUTPUT_BYTES) return;
        }
    }
}

function startsWith(body: Uint8Array, magic: string): boolean {
    if (body.length < magic.length) return false;
    for (let i = 0; i < magic.length; i++) if (body[i] !== magic.charCodeAt(i)) return false;
    return true;
}
