import { useEffect, useState } from 'react';

/** The current time, refreshed every `every` ms (countdowns, day lines). */
export function useNow(every: number): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), every);
        return () => clearInterval(id);
    }, [every]);
    return now;
}

/** Midnight of the day `ms` falls in (local time). */
export function startOfDay(ms: number): number {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}
