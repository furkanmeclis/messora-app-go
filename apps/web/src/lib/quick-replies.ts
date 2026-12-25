import { fold } from '../i18n/text.ts';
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
    const q = fold(query);
    return list.filter(
        (r) =>
            fold(r.shortcut).startsWith(q) ||
            (q.length >= 2 &&
                (fold(r.title).includes(q) || fold(r.body).includes(q))),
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

/** A text's parts: plain text, and "{{…}}" that will not be filled in. */
export function quickReplyParts(
    body: string,
): { text: string; unknown: boolean }[] {
    return body
        .split(/(\{\{[^{}]*\}\})/)
        .filter(Boolean)
        .map((text) => ({
            text,
            unknown:
                /^\{\{[^{}]*\}\}$/.test(text) &&
                !/^\{\{\s*(contact|agent)\.name\s*\}\}$/.test(text),
        }));
}

/** The placeholders the server refuses, each once: "{{first_name}}". */
export function unknownVariables(body: string): string[] {
    return [
        ...new Set(
            quickReplyParts(body)
                .filter((p) => p.unknown)
                .map((p) => p.text),
        ),
    ];
}
