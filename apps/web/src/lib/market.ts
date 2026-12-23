import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';

export type ItemKind = Schemas['ExtensionItemKind'];

/** The order "What it adds" and installations list item kinds in. */
export const ITEM_KINDS: ItemKind[] = [
    'tag',
    'group',
    'segment',
    'template_draft',
    'automation',
];

/** The panel page of an item an extension created. */
export function itemHref(kind: ItemKind, id: string): string {
    switch (kind) {
        case 'tag':
            return `/contacts/tags/${id}`;
        case 'group':
            return `/contacts/groups/${id}`;
        case 'segment':
            return `/contacts/segments/${id}`;
        case 'template_draft':
            return `/templates/new?draft=${id}`;
        case 'automation':
            return `/automations/${id}`;
    }
}

const CATEGORIES = new Set([
    'crm',
    'ecommerce',
    'erp',
    'support',
    'automation',
    'calendar',
    'payments',
    'shipping',
    'marketing',
    'forms',
    'analytics',
    'education',
    'content',
    'addon',
    'service',
    'automation-recipes',
]);

/** The Market category of the ready automations (content packs). */
export const AUTOMATION_RECIPES = 'automation-recipes';

/** The Market filtered to one category (a shelf), e.g. the ready automations. */
export function marketShelfHref(category: string): string {
    return `/market?category=${encodeURIComponent(category)}`;
}

/** The label key of a category (null for one the panel does not know). */
export function categoryKey(category: string): MessageKey | null {
    return CATEGORIES.has(category)
        ? (`market.categories.${category}` as MessageKey)
        : null;
}

/** Groups items by kind in ITEM_KINDS order, leaving empty kinds out. */
export function byKind<T extends { kind: ItemKind }>(
    items: T[],
): [ItemKind, T[]][] {
    return ITEM_KINDS.map(
        (k) => [k, items.filter((i) => i.kind === k)] as [ItemKind, T[]],
    ).filter(([, list]) => list.length > 0);
}

/**
 * The icon as an image source. The SVG is never put into the page as
 * markup: an <img> does not run scripts or load other resources.
 */
export function iconSrc(svg: string | null | undefined): string | null {
    return svg ? `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` : null;
}

/** Text for searching: lower case, without accents ("Sipariş" ~ "siparis"). */
export function foldText(s: string): string {
    return s
        .replace(/[İIı]/g, 'i')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();
}

type Listed = Pick<
    Schemas['Extension'],
    'name' | 'summary' | 'kind' | 'categories' | 'installed' | 'free'
> & {
    /** A package's parts: the search finds the package by them. */
    parts?: { name: string; summary: string }[];
};

/**
 * A filter of the catalogue: everything, installed, free, one kind
 * ("kind:integration") or one category ("cat:ecommerce").
 */
export type Facet =
    'all' | 'installed' | 'free' | `kind:${string}` | `cat:${string}`;

/** The catalogue's first filter from the page's `category` (a shelf link). */
export function initialFacet(category: string | undefined): Facet {
    return category && /^[a-z0-9][a-z0-9-]{0,39}$/.test(category)
        ? `cat:${category}`
        : 'all';
}

/** The kinds and categories the catalogue has, with their counts. */
export function facetsOf(list: Listed[]): { facet: Facet; count: number }[] {
    const kinds = new Map<string, number>();
    const cats = new Map<string, number>();
    for (const e of list) {
        kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1);
        for (const c of new Set(e.categories)) {
            if (c !== e.kind) cats.set(c, (cats.get(c) ?? 0) + 1);
        }
    }
    return [
        ...[...kinds].map(([k, count]) => ({
            facet: `kind:${k}` as Facet,
            count,
        })),
        ...[...cats]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([c, count]) => ({ facet: `cat:${c}` as Facet, count })),
    ];
}

/** The extensions matching a search text and a facet, in their order. */
export function filterCatalogue<T extends Listed>(
    list: T[],
    query: string,
    facet: Facet,
): T[] {
    const words = foldText(query).split(/\s+/).filter(Boolean);
    return list.filter((e) => {
        if (facet === 'installed' && !e.installed) return false;
        if (facet === 'free' && !e.free) return false;
        if (facet.startsWith('kind:') && e.kind !== facet.slice(5))
            return false;
        if (facet.startsWith('cat:') && !e.categories.includes(facet.slice(4)))
            return false;
        if (words.length === 0) return true;
        const text = foldText(
            [e, ...(e.parts ?? [])]
                .map((x) => `${x.name} ${x.summary}`)
                .join(' '),
        );
        return words.every((w) => text.includes(w));
    });
}

type ItemState = Pick<
    Schemas['InstalledExtensionItem'],
    'kind' | 'state' | 'modified' | 'active'
>;

/** What the detail page says about an installed item, most important first. */
export function itemStatus(
    it: ItemState,
): 'missing' | 'submitted' | 'modified' | 'active' | 'present' {
    if (it.state !== 'present') return it.state;
    if (it.modified) return 'modified';
    if (it.kind === 'automation' && it.active) return 'active';
    return 'present';
}

/** Restoring brings back automations and template drafts only. */
export function canRestore(
    it: Pick<Schemas['InstalledExtensionItem'], 'kind'>,
): boolean {
    return it.kind === 'automation' || it.kind === 'template_draft';
}

/** The items "Restore all" changes: deleted or edited, restorable ones. */
export function needsRestore<T extends ItemState>(items: T[]): T[] {
    return items.filter(
        (it) => canRestore(it) && (it.state !== 'present' || it.modified),
    );
}

/** The Meta templates of an installation's drafts, once each. */
export function metaTemplatesOf(
    items: Pick<Schemas['InstalledExtensionItem'], 'meta_templates'>[],
): Schemas['ExtensionMetaTemplate'][] {
    const seen = new Set<string>();
    const out: Schemas['ExtensionMetaTemplate'][] = [];
    for (const it of items) {
        for (const t of it.meta_templates ?? []) {
            if (seen.has(t.id)) continue;
            seen.add(t.id);
            out.push(t);
        }
    }
    return out;
}
