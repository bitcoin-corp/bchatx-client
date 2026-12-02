const ONESAT = 'https://api.1sat.app/1sat';
const OUTPOINT = /^[0-9a-f]{64}_\d{1,6}$/;
export const thumbUrl = (outpoint: string | null | undefined, px = 384): string | null => {
  const op = outpoint?.replace('.', '_');
  return op && OUTPOINT.test(op) ? `${ONESAT}/ordfs/image/${op}?w=${px}&h=${px}&fit=fill&f=webp&q=70` : null;
};

export const ORDFS = 'https://ordfs.network';
export const MAX_MEDIA_PER_POST = 8;
export const MAX_LINK_CARDS = 2;

export type MediaKind = 'image' | 'video' | 'audio' | 'model';
export type FeedMedia = {
  kind: MediaKind;
  src: string;
  mime: string;
  thumb: string | null;
  ref: string | null;
  poster?: string | null;
  guessed?: boolean;
};
export type LinkEmbed =
  | { kind: 'youtube'; id: string; url: string; thumb: string }
  | { kind: 'vimeo'; id: string; url: string }
  | { kind: 'link'; url: string; host: string };

const IMAGE_MIME = /^image\/(jpeg|jpg|png|gif|webp|avif)$/;
const VIDEO_MIME = /^video\/(mp4|webm|quicktime)$/;
const AUDIO_MIME = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|ogg|wav|x-wav|wave|webm)$/;

export function kindOf(mime: string): MediaKind | null {
  const m = mime.trim().toLowerCase().split(';')[0];
  if (IMAGE_MIME.test(m)) return 'image';
  if (VIDEO_MIME.test(m)) return 'video';
  if (AUDIO_MIME.test(m)) return 'audio';
  return null;
}

const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  wav: 'audio/wav',
};
export const mimeFromPath = (path: string): string | null => {
  const m = path.toLowerCase().match(/\.([a-z0-9]{2,4})$/);
  return (m && EXT_MIME[m[1]]) || null;
};

const TXID = '[0-9a-f]{64}';
export function refToOutpoint(ref: string): string | null {
  const r = ref.trim();
  let m = r.match(new RegExp(`^(?:b|1sat|ord)://(${TXID})(?:[._](\\d{1,6}))?(?:$|[/?#])`, 'i'));
  if (m) return `${m[1]}_${m[2] ?? '0'}`.toLowerCase();
  m = r.match(new RegExp(`^bitfs://(${TXID})\\.out\\.(\\d{1,6})`, 'i'));
  if (m) return `${m[1]}_${m[2]}`.toLowerCase();
  m = r.match(new RegExp(`^(${TXID})(?:[._](\\d{1,6}))?$`, 'i'));
  if (m) return `${m[1]}_${m[2] ?? '0'}`.toLowerCase();
  m = r.match(
    new RegExp(
      `^https://(?:ordfs\\.network|api\\.1sat\\.app(?:/1sat)?|ordinals\\.gorillapool\\.io|(?:www\\.)?3dordi\\.io)/(?:content/|ordinal/|ordfs/)?(${TXID})(?:[._](\\d{1,6}))?(?:$|[/?#])`,
      'i',
    ),
  );
  if (m) return `${m[1]}_${m[2] ?? '0'}`.toLowerCase();
  return null;
}

export const ordfsUrl = (outpoint: string) => `${ORDFS}/${outpoint}`;

export function chainMedia(outpoint: string, mime: string, guessed = false): FeedMedia | null {
  const kind = kindOf(mime);
  if (!kind) return null;
  return {
    kind,
    src: ordfsUrl(outpoint),
    mime: mime.toLowerCase(),
    thumb: kind === 'image' ? thumbUrl(outpoint) : null,
    ref: outpoint,
    ...(guessed ? { guessed } : {}),
  };
}

const BASE64 = /^[A-Za-z0-9+/=\s]+$/;
const RAW_HTTPS = /^https:\/\/[^\s"'<>]+$/i;

export function mediaFromB(
  b: { mime: string; content: string; filename?: string },
  txid: string,
  index: number,
): FeedMedia | null {
  const mime = b.mime.toLowerCase();
  const kind = kindOf(mime);
  if (!kind) return null;
  const content = b.content.trim();
  if (!content) return index === 0 ? chainMedia(`${txid.toLowerCase()}_0`, mime) : null;
  if (content.length > 16 && BASE64.test(content)) {
    return { kind, src: `data:${mime};base64,${content.replace(/\s/g, '')}`, mime, thumb: null, ref: txid };
  }
  const op = refToOutpoint(content);
  if (op) return chainMedia(op, mime);
  if (RAW_HTTPS.test(content)) return { kind, src: content, mime, thumb: null, ref: null };
  return null;
}

export const isPosterName = (filename?: string) => !!filename && /^poster[._-]/i.test(filename);

export function mediaFromMap(map: Record<string, unknown>): FeedMedia[] {
  const out: FeedMedia[] = [];
  for (const [k, v] of Object.entries(map)) {
    if (!/^media_\d{1,2}$/.test(k) || typeof v !== 'string') continue;
    const [ref, mime] = v.split('|');
    const op = refToOutpoint(ref ?? '');
    const m = op && mime ? chainMedia(op, mime) : null;
    if (m) out.push(m);
  }
  return out;
}

const YT =
  /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;
const VIMEO = /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{6,12})/i;

export function linkEmbed(url: string): LinkEmbed | null {
  const y = url.match(YT);
  if (y) return { kind: 'youtube', id: y[1], url, thumb: `https://i.ytimg.com/vi/${y[1]}/mqdefault.jpg` };
  const v = url.match(VIMEO);
  if (v) return { kind: 'vimeo', id: v[1], url };
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return { kind: 'link', url, host: u.hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}

const URL_RE = /(?:https?|b|1sat|ord|bitfs):\/\/[^\s<>"'`)\]]+/gi;
const MD_IMAGE = /!\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)/g;
const trimUrl = (u: string) => u.replace(/[.,;:!?…'"）！。]+$/u, '');

export function mediaFromText(text: string): { text: string; media: FeedMedia[]; links: LinkEmbed[] } {
  const media: FeedMedia[] = [];
  const links: LinkEmbed[] = [];
  const seen = new Set<string>();
  const add = (raw: string, fromMdImage: boolean) => {
    const url = trimUrl(raw);
    if (seen.has(url)) return;
    seen.add(url);
    const op = refToOutpoint(url);
    if (op) {
      const mime = mimeFromPath(url) ?? (fromMdImage ? 'image/jpeg' : null);
      const m = mime ? chainMedia(op, mime) : chainMedia(op, 'image/webp', true);
      if (m && !media.some((x) => x.ref === op)) media.push(m);
      return;
    }
    if (!/^https?:\/\//i.test(url)) return;
    const mime = mimeFromPath(url.split(/[?#]/)[0]);
    if (/^https:/i.test(url) && (mime || fromMdImage)) {
      const m = kindOf(mime ?? 'image/jpeg');
      if (m) media.push({ kind: m, src: url, mime: mime ?? 'image/jpeg', thumb: null, ref: null });
      return;
    }
    const e = linkEmbed(url);
    if (e) links.push(e);
  };
  const stripped = text.replace(MD_IMAGE, (_all, u: string) => {
    add(u, true);
    return '';
  });
  for (const u of stripped.match(URL_RE) ?? []) add(u, false);
  const rich = links.filter((l) => l.kind !== 'link');
  const plain = links.filter((l) => l.kind === 'link').slice(0, Math.max(0, MAX_LINK_CARDS - rich.length));
  return { text: stripped.replace(/\n{3,}/g, '\n\n').trim(), media, links: [...rich, ...plain] };
}

export function dedupeMedia(list: FeedMedia[]): FeedMedia[] {
  const seen = new Set<string>();
  const out: FeedMedia[] = [];
  for (const m of list) {
    const k = m.ref && !m.src.startsWith('data:') ? m.ref : m.src.slice(0, 200);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(m);
  }
  return out.slice(0, MAX_MEDIA_PER_POST);
}

export function mediaSafety(media: FeedMedia[], links: LinkEmbed[] = []): { ids: string[]; texts: string[] } {
  const ids: string[] = [];
  const texts: string[] = [];
  for (const m of media) {
    if (m.ref) {
      ids.push(m.ref);
      if (m.ref.includes('_')) ids.push(m.ref.split('_')[0]);
    }
    if (!m.src.startsWith('data:')) texts.push(m.src);
  }
  for (const l of links) texts.push(l.url);
  return { ids, texts };
}
