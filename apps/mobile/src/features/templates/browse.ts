import type { Schemas } from '@/api/client';
import { templateKey } from '@/features/inbox/templates';

import { matchTemplate, searchWords } from './search';

export { exampleText } from './examples';

type Template = Schemas['Template'];

export type TemplateFilter = {
    q: string;
    status?: string;
    category?: string;
    language?: string;
    /** A tag's id. */
    tag?: string;
};

/** Search in everything a template says; then the filters. */
export function browseTemplates(
    list: readonly Template[],
    f: TemplateFilter,
): Template[] {
    const words = searchWords(f.q);
    return list.filter((t) => {
        if (f.status && t.status.toUpperCase() !== f.status) return false;
        if (f.category && t.category.toUpperCase() !== f.category) return false;
        if (f.language && t.language !== f.language) return false;
        if (f.tag && !t.tags?.some((x) => x.id === f.tag)) return false;
        return matchTemplate(t, words) !== null;
    });
}

/** The values a filter can have, given what is there, most frequent first. */
export function facet(
    list: readonly Template[],
    of: (t: Template) => string,
): string[] {
    const n = new Map<string, number>();
    for (const t of list) n.set(of(t), (n.get(of(t)) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/** The templates behind a list of recent keys, in that order. */
export function recentOf(
    list: readonly Template[],
    recent: readonly string[],
): Template[] {
    return recent
        .map((k) => list.find((t) => templateKey(t) === k))
        .filter((t): t is Template => t !== undefined);
}
