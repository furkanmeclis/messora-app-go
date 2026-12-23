import type { Schemas } from '@/api/client';

type Clock = Schemas['SLAClock'];

/** The panel path of a ticket (notifications and push messages). */
export function ticketPath(id: string): string {
    return `/tickets/${id}`;
}

export type SlaBadge = {
    tone: 'neutral' | 'warning' | 'danger';
    /** When the nearest running clock ends (null once breached). */
    due: string | null;
};

/**
 * The badge of a conversation's or ticket's SLA clocks: breached (red), the
 * nearest running clock (amber within `warnMinutes`), or nothing when no
 * clock runs.
 */
export function slaBadge(
    clocks: readonly Clock[],
    now: number,
    warnMinutes: number,
): SlaBadge | null {
    const live = clocks.filter(
        (c) => c.state === 'running' || c.state === 'paused' || c.breached,
    );
    if (live.some((c) => c.breached && c.state !== 'met'))
        return { tone: 'danger', due: null };
    const running = live
        .filter((c) => c.state === 'running' && c.due_at)
        .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!));
    const next = running[0];
    if (!next) return null;
    const left = Date.parse(next.due_at!) - now;
    return {
        tone: left <= warnMinutes * 60_000 ? 'warning' : 'neutral',
        due: next.due_at,
    };
}
