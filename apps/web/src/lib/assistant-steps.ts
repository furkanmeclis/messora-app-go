/**
 * Ora's steps as the chat shows them, free of React so it can be unit tested:
 * reads that follow each other are one line that opens; what changes something
 * stands for itself.
 */
import type { AssistantPart } from './assistant.ts';

export type StepGroup = {
    id: string;
    steps: AssistantPart[];
    /** The answer is still being written and these are its last steps. */
    live: boolean;
};

/** A read that needs no decision (any more). */
const isStep = (p: AssistantPart) =>
    p.type === 'tool' && !p.write && p.state !== 'pending';

export function groupSteps(
    parts: readonly AssistantPart[],
    streaming: boolean,
): (AssistantPart | StepGroup)[] {
    const out: (AssistantPart | StepGroup)[] = [];
    let group: StepGroup | null = null;
    for (const p of parts) {
        if (!isStep(p)) {
            group = null;
            out.push(p);
            continue;
        }
        if (!group) {
            group = {
                id: `steps-${p.id ?? out.length}`,
                steps: [],
                live: false,
            };
            out.push(group);
        }
        group.steps.push(p);
    }
    if (group) group.live = streaming;
    return out;
}

export const isGroup = (x: AssistantPart | StepGroup): x is StepGroup =>
    'steps' in x;

/** How a group went, for its one line. */
export function stepsSummary(steps: readonly AssistantPart[]): {
    total: number;
    failed: number;
    /** Declined or never run. */
    skipped: number;
    /** What took time, in whole seconds; null when it is not known. */
    seconds: number | null;
} {
    const ms = steps.reduce((n, s) => n + (s.duration_ms ?? 0), 0);
    return {
        total: steps.length,
        failed: steps.filter((s) => s.state === 'error').length,
        skipped: steps.filter(
            (s) => s.state === 'denied' || s.state === 'cancelled',
        ).length,
        seconds: ms > 0 ? Math.max(1, Math.round(ms / 1000)) : null,
    };
}
