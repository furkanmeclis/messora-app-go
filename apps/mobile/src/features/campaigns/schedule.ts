import { addDays, fromWall, toWall } from '@/ui/date';

/**
 * Quick choices for a campaign's start: in an hour (rounded to the quarter)
 * and tomorrow at 09:00, both on the clock of the person's time zone.
 */
export function presets(
    zone: string,
    now = new Date(),
): { key: 'hour' | 'morning'; at: Date }[] {
    const quarter = 15 * 60_000;
    return [
        {
            key: 'hour',
            at: new Date(
                Math.ceil((now.getTime() + 60 * 60_000) / quarter) * quarter,
            ),
        },
        {
            key: 'morning',
            at: fromWall(
                { ...addDays(toWall(now, zone), 1), hour: 9, minute: 0 },
                zone,
            ),
        },
    ];
}
