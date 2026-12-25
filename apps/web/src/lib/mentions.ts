import { fold } from '../i18n/text.ts';

/** "… @ay" with the caret after it → the name being typed, "ay". */
export function mentionQuery(
    text: string,
    caret: number,
): { query: string; start: number } | null {
    const m = /(?:^|\s)@([\p{L}\p{M}'.-]*(?: [\p{L}\p{M}'.-]*)?)$/u.exec(
        text.slice(0, caret),
    );
    if (!m) return null;
    const query = m[1] ?? '';
    return { query, start: caret - query.length - 1 };
}

/** The people whose name (or a part of it) starts with what was typed. */
export function matchMentions<T extends { name: string }>(
    people: readonly T[],
    query: string,
): T[] {
    const q = fold(query);
    return people.filter((p) => {
        const name = fold(p.name);
        return (
            name.startsWith(q) || name.split(/\s+/).some((w) => w.startsWith(q))
        );
    });
}
