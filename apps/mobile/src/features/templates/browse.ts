import type { Schemas } from '@/api/client';
import { parseComponents, templateKey } from '@/features/inbox/templates';
import { fold } from '@/i18n/text';

import { languageName } from './languages';
import { shapeOf } from './params';

type Template = Schemas['Template'];

/**
 * Example values of a template's variables as Meta approved them, for
 * previews: "Hi Ayşe" reads better than "Hi {{1}}".
 */
export function exampleText(t: Template): {
    header: Record<string, string>;
    body: Record<string, string>;
} {
    const header: Record<string, string> = {};
    const body: Record<string, string> = {};
    for (const [k, v] of Object.entries(shapeOf(t).examples)) {
        if (k.startsWith('header:')) header[k.slice(7)] = v;
        else if (k.startsWith('body:')) body[k.slice(5)] = v;
    }
    return { header, body };
}

export type TemplateFilter = {
    q: string;
    status?: string;
    category?: string;
    language?: string;
};

/** Search in the name, the language and the texts; then the filters. */
export function browseTemplates(
    list: readonly Template[],
    f: TemplateFilter,
): Template[] {
    const words = fold(f.q)
        .split(/[\s_]+/)
        .filter(Boolean);
    return list.filter((t) => {
        if (f.status && t.status.toUpperCase() !== f.status) return false;
        if (f.category && t.category.toUpperCase() !== f.category) return false;
        if (f.language && t.language !== f.language) return false;
        if (!words.length) return true;
        const p = parseComponents(t.components);
        const hay = fold(
            [
                t.name,
                t.language,
                languageName(t.language),
                p.header,
                p.body,
                p.footer,
                ...p.buttons.map((b) => b.text),
                ...p.cards.map((c) => c.body),
            ]
                .filter(Boolean)
                .join(' '),
        );
        return words.every((w) => hay.includes(w));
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
