/** Day helpers of the platform admin lists (pure, no imports). */

/** The platform's business time zone. */
export const PLATFORM_TZ = 'Europe/Istanbul';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The calendar day (YYYY-MM-DD) of an instant in a time zone. */
export function dayOf(iso: string, timeZone = PLATFORM_TZ): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(d);
}

/**
 * Whether an instant falls in the inclusive day range [from, to] of the
 * time zone. An empty or malformed bound is no bound.
 */
export function inDayRange(
    iso: string,
    from: string | undefined,
    to: string | undefined,
    timeZone = PLATFORM_TZ,
): boolean {
    const day = dayOf(iso, timeZone);
    if (!day) return false;
    if (from && DAY.test(from) && day < from) return false;
    if (to && DAY.test(to) && day > to) return false;
    return true;
}

/** The longest range the acquisition report accepts, in days. */
export const ACQUISITION_MAX_DAYS = 731;

/**
 * The from/to the acquisition report may be asked for. The API refuses a
 * start after the end (the end defaults to today) and a range longer than
 * ACQUISITION_MAX_DAYS; such a start is dropped and `invalid` is set, so
 * the page shows a message instead of failing.
 */
export function acquisitionRange(
    from: string | undefined,
    to: string | undefined,
    today: string,
): { from?: string; to?: string; invalid: boolean } {
    const f = from && DAY.test(from) ? from : undefined;
    const t = to && DAY.test(to) ? to : undefined;
    if (!f) return { to: t, invalid: false };
    const end = t ?? today;
    const span =
        (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${f}T00:00:00Z`)) /
        86_400_000;
    if (span < 0 || span > ACQUISITION_MAX_DAYS)
        return { to: t, invalid: true };
    return { from: f, to: t, invalid: false };
}
