/** Parses a local "YYYY-MM-DD" and "HH:MM" into a Date (null if invalid). */
export function parseLocal(date: string, time: string): Date | null {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
    const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    if (!d || !t) return null;
    const [y, mo, da] = [Number(d[1]), Number(d[2]), Number(d[3])];
    const [h, mi] = [Number(t[1]), Number(t[2])];
    if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59)
        return null;
    const out = new Date(y, mo - 1, da, h, mi, 0, 0);
    if (out.getMonth() !== mo - 1 || out.getDate() !== da) return null;
    return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatLocalDate(d: Date): string {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatLocalTime(d: Date): string {
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Quick choices: in an hour (rounded to the quarter), tomorrow 09:00. */
export function presets(
    now = new Date(),
): { key: 'hour' | 'morning'; at: Date }[] {
    const hour = new Date(now.getTime() + 60 * 60_000);
    hour.setMinutes(Math.ceil(hour.getMinutes() / 15) * 15, 0, 0);
    const morning = new Date(now);
    morning.setDate(morning.getDate() + 1);
    morning.setHours(9, 0, 0, 0);
    return [
        { key: 'hour', at: hour },
        { key: 'morning', at: morning },
    ];
}
