import type { QuickReply } from './types';

/** The variables a quick reply may hold (filled in when it is used). */
export const QUICK_REPLY_VARIABLES = [
    '{{contact.name}}',
    '{{agent.name}}',
] as const;

/** The stored form of a shortcut (the server applies the same rules). */
export function normalizeShortcut(s: string): string {
    return s
        .trim()
        .replace(/^\/+/, '')
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}_-]/gu, '')
        .slice(0, 32);
}

/** "/hou" at the start of the box → the query "hou"; otherwise null. */
export function slashQuery(text: string): string | null {
    const m = /^\/([\p{L}\p{N}_-]*)$/u.exec(text);
    return m ? (m[1] ?? '').toLowerCase() : null;
}

/** The replies a "/" query offers: shortcut prefix, or title/text hits. */
export function matchQuickReplies(
    list: readonly QuickReply[],
    query: string,
): QuickReply[] {
    const q = query.toLowerCase();
    return list.filter(
        (r) =>
            r.shortcut.startsWith(q) ||
            (q.length >= 2 &&
                (r.title.toLowerCase().includes(q) ||
                    r.body.toLowerCase().includes(q))),
    );
}

const VARIABLE = /\{\{\s*(contact|agent)\.name\s*\}\}/g;

/**
 * Fills {{contact.name}} and {{agent.name}} (the server's rules: a missing
 * name is nothing and the result is trimmed).
 */
export function renderQuickReply(
    body: string,
    contactName: string,
    agentName: string,
): string {
    return body
        .replace(VARIABLE, (_m, who: string) =>
            (who === 'contact' ? contactName : agentName).trim(),
        )
        .trim();
}
