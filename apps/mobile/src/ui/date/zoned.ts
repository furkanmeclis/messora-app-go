/**
 * Wall-clock times in a named IANA time zone (the person's own setting),
 * whatever zone the phone is in. The same approach as the panel's
 * `lib/timezone.ts`. Times go to the API as ISO instants; a `Wall` only
 * exists while somebody looks at or picks a time.
 */
export type Wall = {
    year: number;
    /** 1–12. */
    month: number;
    day: number;
    hour: number;
    minute: number;
};

const formats = new Map<string, Intl.DateTimeFormat>();

function clock(timeZone: string): Intl.DateTimeFormat {
    let f = formats.get(timeZone);
    if (!f) {
        f = new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
        formats.set(timeZone, f);
    }
    return f;
}

/** The phone's own time zone. */
export function deviceTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** The zone, or the phone's when the name is missing or unknown. */
export function safeTimeZone(zone?: string | null): string {
    if (!zone) return deviceTimeZone();
    try {
        clock(zone);
        return zone;
    } catch {
        return deviceTimeZone();
    }
}

const invalid = (d: Date) => Number.isNaN(d.getTime());

/** What the clock in `timeZone` shows at this instant. */
export function toWall(at: Date, timeZone: string): Wall {
    const p = clock(timeZone).formatToParts(at);
    const get = (type: string) =>
        Number(p.find((x) => x.type === type)?.value ?? 0);
    return {
        year: get('year'),
        month: get('month'),
        day: get('day'),
        hour: get('hour') % 24,
        minute: get('minute'),
    };
}

const asUtc = (w: Wall) =>
    Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);

/** Minutes the zone is ahead of UTC at this instant. */
export function offsetMinutes(at: Date, timeZone: string): number {
    const minute = Math.floor(at.getTime() / 60_000) * 60_000;
    return (asUtc(toWall(at, timeZone)) - minute) / 60_000;
}

/**
 * The instant a wall-clock time in `timeZone` means. A time the clocks
 * skip in spring moves on by the skipped hour; one they repeat in autumn
 * is the first of the two.
 */
export function fromWall(w: Wall, timeZone: string): Date {
    const guess = asUtc(w);
    const before = offsetMinutes(new Date(guess - 86_400_000), timeZone);
    const after = offsetMinutes(new Date(guess + 86_400_000), timeZone);
    for (const offset of [before, after]) {
        const at = new Date(guess - offset * 60_000);
        if (asUtc(toWall(at, timeZone)) === guess) return at;
    }
    return new Date(guess - before * 60_000);
}

/** The calendar day `days` later. */
export function addDays(w: Wall, days: number): Wall {
    const d = new Date(Date.UTC(w.year, w.month - 1, w.day + days));
    return {
        ...w,
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate(),
    };
}

/** Orders two calendar days; 0 for the same day. */
export function compareDays(a: Wall, b: Wall): number {
    return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** "GMT+3", "GMT−3:30", "GMT". */
export function offsetLabel(at: Date, timeZone: string): string {
    const total = offsetMinutes(at, timeZone);
    if (!total) return 'GMT';
    const abs = Math.abs(total);
    const rest = abs % 60;
    return `GMT${total < 0 ? '−' : '+'}${Math.floor(abs / 60)}${
        rest ? `:${String(rest).padStart(2, '0')}` : ''
    }`;
}

/** "Istanbul (GMT+3)": the zone's city and its offset at this instant. */
export function zoneLabel(at: Date, timeZone: string, intl = 'en'): string {
    const last = timeZone.split('/').pop() ?? timeZone;
    const city = last.replace(/_/g, ' ');
    const name =
        city === 'Istanbul' && intl.startsWith('tr') ? 'İstanbul' : city;
    return /^(UTC|GMT)$/i.test(name)
        ? 'UTC'
        : `${name} (${offsetLabel(at, timeZone)})`;
}

/** Formats an instant as the clock in `timeZone` shows it. */
export function formatIn(
    at: string | Date,
    timeZone: string,
    intl: string,
    options: Intl.DateTimeFormatOptions = {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    },
): string {
    const d = typeof at === 'string' ? new Date(at) : at;
    if (invalid(d)) return '';
    return new Intl.DateTimeFormat(intl, { ...options, timeZone }).format(d);
}

/** Six weeks of a month, Monday first; null outside the month. */
export function monthGrid(year: number, month: number): (number | null)[][] {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const lead = (first + 6) % 7;
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return Array.from({ length: 6 }, (_, week) =>
        Array.from({ length: 7 }, (_, i) => {
            const day = week * 7 + i - lead + 1;
            return day >= 1 && day <= count ? day : null;
        }),
    );
}

/** Monday to Sunday in the app's language, short and in full. */
export function weekdays(intl: string): { short: string; long: string }[] {
    const name = (weekday: 'short' | 'long', i: number) =>
        new Intl.DateTimeFormat(intl, { weekday, timeZone: 'UTC' }).format(
            // 1 January 2024 is a Monday.
            new Date(Date.UTC(2024, 0, 1 + i)),
        );
    return Array.from({ length: 7 }, (_, i) => ({
        short: name('short', i),
        long: name('long', i),
    }));
}

/** "December 2026" in the app's language. */
export function monthTitle(year: number, month: number, intl: string): string {
    return new Intl.DateTimeFormat(intl, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** "09:05", the time of a wall clock. */
export function timeLabel(w: Pick<Wall, 'hour' | 'minute'>): string {
    return `${String(w.hour).padStart(2, '0')}:${String(w.minute).padStart(2, '0')}`;
}
