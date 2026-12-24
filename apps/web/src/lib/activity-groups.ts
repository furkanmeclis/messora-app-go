// The conversation timeline with runs of "message sent" folded into one.

type Item = { id: string; kind: string };

export type ActivityEntry<T> =
    | { kind: 'one'; item: T }
    /** Two or more sent messages with nothing else between them. */
    | { kind: 'sent'; id: string; items: T[] };

/** Folds neighbouring message_sent items; everything else, a failed
 * message included, stays on its own. The order is kept. */
export function groupActivity<T extends Item>(items: T[]): ActivityEntry<T>[] {
    const out: ActivityEntry<T>[] = [];
    let run: T[] = [];
    const flush = () => {
        const [first] = run;
        if (first)
            out.push(
                run.length === 1
                    ? { kind: 'one', item: first }
                    : { kind: 'sent', id: first.id, items: run },
            );
        run = [];
    };
    for (const item of items) {
        if (item.kind === 'message_sent') {
            run.push(item);
            continue;
        }
        flush();
        out.push({ kind: 'one', item });
    }
    flush();
    return out;
}
