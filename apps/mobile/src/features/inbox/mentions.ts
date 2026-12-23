/**
 * @mentions in internal notes. The API finds who a note mentions with the
 * same handles (apps/backend/internal/modules/notify/mentions.go): the e-mail's local
 * part, the first name and the whole name without spaces (or with dots),
 * compared case-insensitively. The app inserts the whole-name handle,
 * which is unique more often than a first name.
 */

export type Member = {
    id: string;
    name: string;
    email: string;
    /** A department (its code is the handle): the department's name. */
    department?: string;
};

const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFC');

/** Letters, digits, `.`, `_` and `-` continue a mention. */
export function isMentionChar(ch: string): boolean {
    return /[\p{L}\p{N}._-]/u.test(ch);
}

export function handlesOf(m: Member): string[] {
    const out: string[] = [];
    const local = m.email.split('@')[0];
    if (local && m.email.includes('@')) out.push(fold(local));
    const parts = m.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length) {
        out.push(fold(parts[0]!));
        out.push(fold(parts.join('')));
        out.push(fold(parts.join('.')));
    }
    return [...new Set(out)];
}

/** The handle the app writes for a member ("@AyşeYılmaz"). */
export function mentionHandle(m: Member): string {
    const parts = m.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length) return parts.join('');
    return m.email.split('@')[0] ?? m.name;
}

/**
 * The mention being typed at `cursor`: the text after an `@` that starts
 * a word, up to the cursor. Null when the cursor is not in a mention.
 */
export function mentionAt(
    text: string,
    cursor: number,
): { start: number; query: string } | null {
    const before = [...text.slice(0, cursor)];
    for (let i = before.length - 1; i >= 0; i--) {
        const ch = before[i]!;
        if (ch === '@') {
            if (i > 0 && isMentionChar(before[i - 1]!)) return null;
            const start = before.slice(0, i).join('').length;
            return { start, query: before.slice(i + 1).join('') };
        }
        if (!isMentionChar(ch)) return null;
    }
    return null;
}

/** Members whose name or e-mail starts a word with the query. */
export function matchMembers(
    members: Member[],
    query: string,
    limit = 6,
): Member[] {
    const q = fold(query);
    if (!q) return members.slice(0, limit);
    return members
        .filter((m) => {
            const words = [
                ...fold(m.name).split(/\s+/),
                fold(m.email),
                ...handlesOf(m),
            ];
            return words.some((w) => w.startsWith(q));
        })
        .slice(0, limit);
}

/** Replaces the mention being typed with the member's handle. */
export function insertMention(
    text: string,
    at: { start: number; query: string },
    m: Member,
): { text: string; cursor: number } {
    const handle = `@${mentionHandle(m)} `;
    const end = at.start + 1 + at.query.length;
    const next = text.slice(0, at.start) + handle + text.slice(end);
    return { text: next, cursor: at.start + handle.length };
}

/** Who a note mentions (what the API will notify), in member order. */
export function mentioned(body: string, members: Member[]): Member[] {
    const words = new Set<string>();
    const rs = [...body];
    for (let i = 0; i < rs.length; i++) {
        if (rs[i] !== '@' || (i > 0 && isMentionChar(rs[i - 1]!))) continue;
        let j = i + 1;
        while (j < rs.length && isMentionChar(rs[j]!)) j++;
        const w = rs
            .slice(i + 1, j)
            .join('')
            .replace(/[._-]+$/, '');
        if (w) words.add(fold(w));
        i = j - 1;
    }
    return members.filter((m) => handlesOf(m).some((h) => words.has(h)));
}

/**
 * Who a note can mention: the members, and with the departments-notes
 * extension the departments by their code ("@destek" notifies its members).
 */
export function mentionCandidates(
    users: Member[],
    departments: { id: string; code: string; name: string }[],
    notesInstalled: boolean,
): Member[] {
    if (!notesInstalled) return users;
    return [
        ...users,
        ...departments.map((d) => ({
            id: `department:${d.id}`,
            name: d.code,
            email: '',
            department: d.name,
        })),
    ];
}
