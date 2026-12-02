export const REMINDER_WINDOW_MS = 10 * 60 * 1000;

export interface ScheduleSlot {
    id: string;
    title: string;
    blurb: string;
    room: string;
    weekday: number;
    start: string;
    durationMin: number;
    host: string | null;
}

export function tzOffsetMinutes(tz: string, at: Date): number {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at);
    const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
    return Math.round((wall - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

export function nextOccurrence(slot: Pick<ScheduleSlot, 'weekday' | 'start'>, tz: string, now: Date): Date | null {
    const m = /^(\d{1,2}):(\d{2})$/.exec(slot.start);
    if (!m || slot.weekday < 0 || slot.weekday > 6) return null;
    const [hh, mm] = [Number(m[1]), Number(m[2])];
    const local = new Date(now.getTime() + tzOffsetMinutes(tz, now) * 60000);
    for (let d = 0; d <= 7; d++) {
        const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d));
        if (day.getUTCDay() !== slot.weekday) continue;
        const naive = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, mm);
        const guess = new Date(naive - tzOffsetMinutes(tz, new Date(naive)) * 60000);
        const at = new Date(naive - tzOffsetMinutes(tz, guess) * 60000);
        if (at.getTime() >= now.getTime()) return at;
    }
    return null;
}

export function dueSlots<T extends Pick<ScheduleSlot, 'weekday' | 'start'>>(slots: readonly T[], tz: string, now: Date, windowMs = REMINDER_WINDOW_MS): { slot: T; startsAt: Date }[] {
    const out: { slot: T; startsAt: Date }[] = [];
    for (const slot of slots) {
        const at = nextOccurrence(slot, tz, now);
        if (at && at.getTime() - now.getTime() < windowMs) out.push({ slot, startsAt: at });
    }
    return out;
}

export function reminderPayload(slot: Pick<ScheduleSlot, 'id' | 'title' | 'room'>) {
    const slug = slot.room.toLowerCase();
    return {
        title: 'Starting soon',
        body: slot.title.slice(0, 140),
        data: { kind: 'space_reminder', slot: slot.id, slug, url: `bwalletx://space/${encodeURIComponent(slug)}` },
    };
}
