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
