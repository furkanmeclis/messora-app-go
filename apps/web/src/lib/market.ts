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
]);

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
