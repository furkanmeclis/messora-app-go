import type { Schemas } from '@/lib/types';

type Figures = Schemas['PriceCheckFigures'];
type Change = Schemas['PriceCheckChange'];

export const RATES = [
    'input',
    'output',
    'cached_input',
    'cache_write_5m',
    'cache_write_1h',
] as const;
export type Rate = (typeof RATES)[number];

export type RateDiff = {
    rate: Rate;
    /** Set for the price of requests over this many input tokens. */
    over: number | null;
    from: string | null;
    to: string | null;
};

const same = (a: string | null, b: string | null) =>
    a === b || (a !== null && b !== null && Number(a) === Number(b));

/** The rates that differ, base prices first (all of them for a new price). */
export function rateDiffs(
    current: Figures | null | undefined,
    next: Figures,
): RateDiff[] {
    const out: RateDiff[] = [];
    const add = (
        over: number | null,
        a: Partial<Record<Rate, string | null>> | undefined,
        b: Partial<Record<Rate, string | null>> | undefined,
    ) => {
        for (const rate of RATES) {
            const from = a?.[rate] ?? null;
            const to = b?.[rate] ?? null;
            if (!same(from, to)) out.push({ rate, over, from, to });
        }
    };
    add(null, current ?? undefined, next);
    const limits = [...(current?.thresholds ?? []), ...next.thresholds].map(
        (t) => t.input_tokens_over,
    );
    for (const over of [...new Set(limits)].sort((a, b) => a - b)) {
        const at = (f: Figures | null | undefined) =>
            f?.thresholds.find((t) => t.input_tokens_over === over);
        add(over, at(current), at(next));
    }
    return out;
}

/** The changes "apply all" takes: changed prices that are not held. */
export function safeChanges(changes: Change[]): Change[] {
    return changes.filter((c) => c.change === 'changed' && !c.held.length);
}

export type CheckState = 'never' | 'failed' | 'open' | 'ok';

/** How a source stands; open: something waits for the admin. */
export function checkState(
    status: Schemas['PriceCheckStatus'],
    open: boolean,
): CheckState {
    if (status.error) return 'failed';
    if (!status.last_checked_at) return 'never';
    return open ? 'open' : 'ok';
}
