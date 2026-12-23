// SLA and service-window labels of the inbox and ticket screens.

/** Minutes before due that count as a warning. */
export const WARN_MINUTES = 15;

function relative(ms: number, locale: string): string {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
    const minutes = Math.round(ms / 60_000);
    const abs = Math.abs(minutes);
    if (abs < 60) return rtf.format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 48) return rtf.format(hours, 'hour');
    return rtf.format(Math.round(hours / 24), 'day');
}

/** When an SLA clock is due, and how urgent that is. */
export function formatDue(
    dueAt: string,
    now: Date,
    locale: string,
): { label: string; tone: 'ok' | 'warn' | 'breach' } {
    const ms = new Date(dueAt).getTime() - now.getTime();
    const tone =
        ms < 0 ? 'breach' : ms <= WARN_MINUTES * 60_000 ? 'warn' : 'ok';
    return { label: relative(ms, locale), tone };
}

/** How long the customer service window stays open; null once closed. */
export function windowLabel(
    expiresAt: string | null | undefined,
    now: Date,
    locale: string,
): string | null {
    if (!expiresAt) return null;
    const ms = new Date(expiresAt).getTime() - now.getTime();
    if (ms <= 0) return null;
    return relative(ms, locale);
}
