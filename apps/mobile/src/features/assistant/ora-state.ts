import type { RunEvent } from './logic';

/**
 * What Ora's live icon shows (docs/ASSISTANT.md "The live icon"), as in the
 * panel (apps/web/src/lib/ora-state.ts). Pure: unit-tested; the drawings are
 * in ora-icon.tsx.
 */
export const ORA_STATES = [
    'idle',
    'working',
    'question',
    'approval',
    'news',
    'done',
    'problem',
    'off',
] as const;
export type OraState = (typeof ORA_STATES)[number];

export type OraFacts = {
    /** Not in the plan, paused, switched off or out of credits. */
    off: boolean;
    /** The last run failed or the connection broke. */
    problem: boolean;
    /** Questions of Ora that wait for the member. Nothing sets it yet. */
    questions: number;
    /** Changes that wait for the member's approval. */
    approvals: number;
    working: boolean;
    /** Something new to tell. The tab's badge counts colleagues' answers. */
    news: boolean;
    /** A run just ended well (DONE_MS). */
    done: boolean;
};

export const NO_FACTS: OraFacts = {
    off: false,
    problem: false,
    questions: 0,
    approvals: 0,
    working: false,
    news: false,
    done: false,
};

/** How long "done" shows. */
export const DONE_MS = 2000;

/** Of several things at once the most important one shows. */
export function oraState(f: OraFacts): OraState {
    if (f.off) return 'off';
    if (f.problem) return 'problem';
    if (f.questions > 0) return 'question';
    if (f.approvals > 0) return 'approval';
    if (f.working) return 'working';
    if (f.done) return 'done';
    if (f.news) return 'news';
    return 'idle';
}

/** Errors that mean Ora cannot work at all, not that something broke. */
const OFF_ERRORS = [
    'AI_CREDITS_EXHAUSTED',
    'AI_BUDGET_EXCEEDED',
    'AI_DISABLED',
];

/** What the open chat says about Ora. */
export function chatFacts(c: {
    available: boolean | null;
    running: boolean;
    error: string | null;
    messages: readonly {
        parts: readonly { type: string; state?: string | null }[];
    }[];
}): Pick<OraFacts, 'off' | 'problem' | 'approvals' | 'working'> {
    const off =
        c.available === false ||
        (c.error !== null && OFF_ERRORS.includes(c.error));
    return {
        off,
        problem: !off && c.error !== null,
        approvals: c.messages
            .flatMap((m) => m.parts)
            .filter((p) => p.type === 'tool' && p.state === 'pending').length,
        working: c.running,
    };
}

/** A run that ended with its work done; a question at the end is not. */
export function endedWell(e: RunEvent): boolean {
    return (
        e.event === 'done' &&
        e.data.message.status === 'complete' &&
        !e.data.message.parts.some((p) => p.question?.state === 'open')
    );
}
