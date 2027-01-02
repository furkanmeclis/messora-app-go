import type { AssistantFile } from './logic';

/**
 * A question written on Ora's tab, handed to the new chat that opens for
 * it. It never travels in a link: one that came from outside must not be
 * able to ask something in the member's name.
 */
export type FirstMessage = { text: string; files: AssistantFile[] };

let waiting: FirstMessage | null = null;

export const handOver = (m: FirstMessage) => {
    waiting = m;
};

/** Gives the question once. */
export const takeFirst = (): FirstMessage | null => {
    const m = waiting;
    waiting = null;
    return m;
};
