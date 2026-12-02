export const RECORDING_BADGE = '● Recording';
export const RECORDING_GREEN_ROOM = 'This Space is being recorded';
export const RECORDING_NOT_CONFIGURED = 'Recording is not configured on this server.';

export interface RecordingConfig {
    bucket: string;
    region: string;
    endpoint: string;
    accessKey: string;
    secret: string;
    forcePathStyle: boolean;
    prefix: string;
}

export const RECORDING_ENV_REQUIRED = [
    'SPACE_RECORDING_S3_BUCKET',
    'SPACE_RECORDING_S3_ACCESS_KEY_ID',
    'SPACE_RECORDING_S3_SECRET_ACCESS_KEY',
] as const;

export function recordingConfigFrom(
    get: (name: string) => string | undefined,
): { ok: true; config: RecordingConfig } | { ok: false; reason: 'not-configured'; missing: string[] } {
    const v = (n: string) => (get(n) || '').trim();
    const missing = RECORDING_ENV_REQUIRED.filter((n) => !v(n));
    if (missing.length) return { ok: false, reason: 'not-configured', missing: [...missing] };
    const endpoint = v('SPACE_RECORDING_S3_ENDPOINT');
    return {
        ok: true,
        config: {
            bucket: v('SPACE_RECORDING_S3_BUCKET'),
            accessKey: v('SPACE_RECORDING_S3_ACCESS_KEY_ID'),
            secret: v('SPACE_RECORDING_S3_SECRET_ACCESS_KEY'),
            region: v('SPACE_RECORDING_S3_REGION') || (endpoint ? 'auto' : 'us-east-1'),
            endpoint,
            forcePathStyle: v('SPACE_RECORDING_S3_FORCE_PATH_STYLE')
                ? /^(1|true|yes)$/i.test(v('SPACE_RECORDING_S3_FORCE_PATH_STYLE'))
                : Boolean(endpoint),
            prefix: v('SPACE_RECORDING_S3_PREFIX').replace(/^\/+|\/+$/g, '') || 'spaces',
        },
    };
}

export function mayRecord(input: { isSpaceHost: boolean; isAdmin: boolean; isNamedHost: boolean }): boolean {
    return input.isSpaceHost || input.isAdmin || input.isNamedHost;
}

export type RecordingStatus = 'recording' | 'stopped' | 'failed';

export function recordingTransition(
    current: RecordingStatus | null,
    action: 'start' | 'stop',
): { ok: true } | { ok: false; status: number; error: string } {
    if (action === 'start' && current === 'recording') return { ok: false, status: 409, error: 'Already recording.' };
    if (action === 'stop' && current !== 'recording') return { ok: false, status: 409, error: 'Not recording.' };
    return { ok: true };
}

export function recordingNotice(active: boolean): { badge: string; greenRoom: string } | null {
    return active ? { badge: RECORDING_BADGE, greenRoom: RECORDING_GREEN_ROOM } : null;
}

export function recordingKey(prefix: string, ticker: string, spaceId: string, startedAtIso: string, ext: 'mp4' | 'ogg'): string {
    const t = startedAtIso.replace(/[:.]/g, '-');
    const safeTicker = ticker.toLowerCase().replace(/[^a-z0-9_-]/g, '');
    return `${prefix}/${safeTicker}/${spaceId}/${t}.${ext}`;
}

export interface PublicRecordingFlag {
    active: boolean;
    started_at: string | null;
}

export function publicRecordingFlag(r: { started_at?: string | null } | null | undefined): PublicRecordingFlag {
    return r ? { active: true, started_at: r.started_at ?? null } : { active: false, started_at: null };
}

export function recElapsed(startedAt: string | null | undefined, nowMs: number): string | null {
    if (!startedAt) return null;
    const t = Date.parse(startedAt);
    if (!Number.isFinite(t)) return null;
    const s = Math.max(0, Math.floor((nowMs - t) / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function mayRecordSpeaker(input: {
    hostRecordingActive?: boolean;
    transcriptionMode: 'off' | 'transcribe' | 'agreements';
    speakerConsented: boolean;
}): boolean {
    if (input.transcriptionMode !== 'off' && input.transcriptionMode !== 'transcribe' && input.transcriptionMode !== 'agreements') return false;
    if (input.transcriptionMode === 'off') return false;
    return input.speakerConsented === true;
}

export interface EgressSummary {
    egressId: string;
    roomName: string;
    kind: string | undefined;
    filepath?: string;
}

export function speakerEgressesToStop(egresses: EgressSummary[], sfuRoom: string): string[] {
    return egresses.filter((e) => e.roomName === sfuRoom && e.kind === 'track' && e.egressId).map((e) => e.egressId);
}

export function liveAudioTracks(
    participants: { identity: string; tracks: { sid: string; type: number | string }[] }[],
): { handle: string; trackId: string }[] {
    const out: { handle: string; trackId: string }[] = [];
    for (const p of participants) {
        for (const t of p.tracks || []) {
            const isAudio = t.type === 0 || t.type === 'AUDIO' || t.type === 'audio';
            if (p.identity && t.sid && isAudio) out.push({ handle: p.identity, trackId: t.sid });
        }
    }
    return out;
}

export function speakerEgressesForHandle(egresses: EgressSummary[], sfuRoom: string, handle: string): string[] {
    const h = handle.trim().replace(/^\$/, '').toLowerCase();
    if (!h) return [];
    return egresses
        .filter((e) => e.roomName === sfuRoom && e.kind === 'track' && e.egressId)
        .filter((e) => (e.filepath || '').split('/').pop()?.split('~')[2] === h)
        .map((e) => e.egressId);
}
