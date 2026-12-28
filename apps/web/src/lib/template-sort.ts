/** Orders of a template list; the first one is what everybody starts with. */
export const TEMPLATE_SORTS = ['newest', 'used', 'name'] as const;
export type TemplateSort = (typeof TEMPLATE_SORTS)[number];

type Sortable = {
    name: string;
    language: string;
    newest_at?: string | null;
    last_used_at?: string | null;
};

const time = (iso?: string | null) => (iso ? Date.parse(iso) || 0 : 0);

const byName = (a: Sortable, b: Sortable) =>
    a.name.localeCompare(b.name, 'en', { numeric: true }) ||
    a.language.localeCompare(b.language);

const byNewest = (a: Sortable, b: Sortable) =>
    time(b.newest_at) - time(a.newest_at) || byName(a, b);

/** The templates in this order; ones never used come after the used ones. */
export function sortTemplates<T extends Sortable>(
    list: readonly T[],
    sort: TemplateSort,
): T[] {
    return [...list].sort(
        sort === 'name'
            ? byName
            : sort === 'used'
              ? (a, b) =>
                    time(b.last_used_at) - time(a.last_used_at) ||
                    byNewest(a, b)
              : byNewest,
    );
}
