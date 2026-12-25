import type { AutomationRun, AutomationRunStep } from '@/lib/types';

/** Pure helpers of the run details: what a step came to and what of the
 * engine's log a person is shown. */

export type StepOutcome =
    AutomationRunStep['outcome'] | 'waited' | 'retried' | 'stopped';

/**
 * The outcome of step index as it stands now. The log keeps "waiting" and
 * "retrying" for good; once a later entry followed or the run left that
 * state, the step waited (or was tried again), or was stopped with the run.
 */
export function outcomeOf(
    steps: readonly Pick<AutomationRunStep, 'outcome'>[],
    index: number,
    status: AutomationRun['status'],
): StepOutcome {
    const outcome = steps[index]!.outcome;
    if (outcome !== 'waiting' && outcome !== 'retrying') return outcome;
    if (index === steps.length - 1) {
        if (status === 'waiting') return outcome;
        if (status === 'cancelled') return 'stopped';
    }
    return outcome === 'waiting' ? 'waited' : 'retried';
}

/** Log entries that say nothing to a person (ids aside). */
const INTERNAL = new Set([
    'deduplicated',
    'duration_ms',
    'queued',
    'source',
    'summary_source',
    'action',
    'code',
]);

/** Whether a detail of the log is worth showing: no ids, nothing empty. */
export function isReadable(key: string, value: unknown): boolean {
    if (key === 'id' || key.endsWith('_id') || INTERNAL.has(key)) return false;
    if (value === null || value === undefined || value === '') return false;
    return !(Array.isArray(value) && value.length === 0);
}

/** The details of a step a person is shown, in the log's order. */
export function readable(
    detail: Record<string, unknown> | undefined,
): [string, unknown][] {
    return Object.entries(detail ?? {}).filter(([k, v]) => isReadable(k, v));
}
