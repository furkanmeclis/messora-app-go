/** How long a customer has waited, in the largest unit that says enough. */
export function waited(
    since: string,
    now: number,
): { unit: 'minutes' | 'hours' | 'days'; count: number } {
    const min = Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
    if (min < 60) return { unit: 'minutes', count: Math.max(1, min) };
    if (min < 48 * 60) return { unit: 'hours', count: Math.floor(min / 60) };
    return { unit: 'days', count: Math.floor(min / 1440) };
}

/** What is left of a customer's 24-hour window; null when it is closed. */
export function windowLeft(
    c: { window_open?: boolean; window_expires_at?: string | null },
    now: number,
): { unit: 'minutes' | 'hours'; count: number } | null {
    if (!c.window_open || !c.window_expires_at) return null;
    const min = Math.floor((Date.parse(c.window_expires_at) - now) / 60_000);
    if (!(min > 0)) return null;
    return min < 60
        ? { unit: 'minutes', count: min }
        : { unit: 'hours', count: Math.floor(min / 60) };
}
