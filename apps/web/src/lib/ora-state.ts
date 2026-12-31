/**
 * What Ora's live icon shows (docs/ASSISTANT.md "The live icon"). Pure:
 * unit-tested; the drawings are in components/ora/ora-icon.tsx.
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
    /** Questions of the AI to the team that wait for the member. */
    questions: number;
    /** Colleagues' questions to the member through Ora. */
    colleagues: number;
    /** Changes that wait for the member's approval. */
    approvals: number;
    working: boolean;
    /** Something new to tell: a colleague's answer in a chat. */
    news: boolean;
    /** A run just ended well (DONE_MS). */
    done: boolean;
};

export const NO_FACTS: OraFacts = {
    off: false,
    problem: false,
    questions: 0,
    colleagues: 0,
    approvals: 0,
    working: false,
    news: false,
    done: false,
};

/** How long "done" shows. */
export const DONE_MS = 2000;

/** Of several things at once the most important one shows. */
export function oraState(f: OraFacts): OraState {
    // A colleague waits, whether Ora itself works or not.
    if (f.off) return f.colleagues > 0 ? 'question' : 'off';
    if (f.problem) return 'problem';
    if (f.questions + f.colleagues > 0) return 'question';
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
