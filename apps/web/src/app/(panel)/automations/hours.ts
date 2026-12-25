import {
    businessHoursValid,
    WEEKDAYS,
    type BusinessHours,
} from '../../../lib/departments.ts';

/**
 * The condition "the message came outside working hours": its value is the
 * working hours themselves as JSON, a list of openings for each day; a day
 * left out is closed (docs/AUTOMATIONS.md).
 */
export const OUTSIDE_HOURS = 'message.outside_hours';

export type Weekday = (typeof WEEKDAYS)[number];

/** What a new condition starts with: every day but Sunday, 09:00–18:00. */
export const DEFAULT_HOURS = JSON.stringify(
    Object.fromEntries(
        WEEKDAYS.filter((d) => d !== 'sun').map((d) => [
            d,
            [{ start: '09:00', end: '18:00' }],
        ]),
    ),
);

/** The hours of a condition's value; nothing readable is closed all week. */
export function parseHours(value: string | undefined): BusinessHours {
    try {
        const v: unknown = JSON.parse(value ?? '');
        if (!v || typeof v !== 'object') return {};
        const out: BusinessHours = {};
        for (const day of WEEKDAYS) {
            const spans = (v as Record<string, unknown>)[day];
            if (Array.isArray(spans) && spans.length > 0) {
                out[day] = spans as BusinessHours[Weekday];
            }
        }
        return out;
    } catch {
        return {};
    }
}

/** Hours the server takes: a day at least, each opening ending later. */
export function hoursValid(value: string | undefined): boolean {
    const h = parseHours(value);
    return Object.keys(h).length > 0 && businessHoursValid(h) === null;
}

/** Opens a day (09:00–18:00) or closes it. */
export function toggleDay(value: string, day: Weekday, open: boolean): string {
    return JSON.stringify({
        ...parseHours(value),
        [day]: open ? [{ start: '09:00', end: '18:00' }] : undefined,
    });
}

/** Changes when an opening of a day starts or ends. */
export function setTime(
    value: string,
    day: Weekday,
    index: number,
    edge: 'start' | 'end',
    time: string,
): string {
    const h = parseHours(value);
    return JSON.stringify({
        ...h,
        [day]: (h[day] ?? []).map((s, i) =>
            i === index ? { ...s, [edge]: time } : s,
        ),
    });
}
