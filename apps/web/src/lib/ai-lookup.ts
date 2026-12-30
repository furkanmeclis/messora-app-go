import type { Translate } from '@/i18n/translate';

/** What a lookup tool is about, by its name (docs/AI.md "Lookups"). */
const TOOLS = {
    find_orders: 'inbox.ai.activity.lookup.tools.find_orders',
    get_order: 'inbox.ai.activity.lookup.tools.get_order',
    search_products: 'inbox.ai.activity.lookup.tools.search_products',
    get_customer_record: 'inbox.ai.activity.lookup.tools.get_customer_record',
    get_product: 'inbox.ai.activity.lookup.tools.get_product',
    search_knowledge: 'inbox.ai.activity.lookup.tools.search_knowledge',
} as const;

const STATUSES = {
    found: 'inbox.ai.activity.lookup.found',
    not_found: 'inbox.ai.activity.lookup.not_found',
    refused: 'inbox.ai.activity.lookup.refused',
    failed: 'inbox.ai.activity.lookup.failed',
    invalid: 'inbox.ai.activity.lookup.invalid',
} as const;

/** One lookup of the AI in a sentence: what it was about and how it ended.
 * A tool this panel does not know yet is "information". */
export function lookupText(
    t: Translate,
    d: { tool?: unknown; status?: unknown; count?: unknown },
): string {
    const tool = TOOLS[String(d.tool) as keyof typeof TOOLS];
    const status = STATUSES[String(d.status) as keyof typeof STATUSES];
    return t(status ?? STATUSES.invalid, {
        what: t(tool ?? 'inbox.ai.activity.lookup.tools.other'),
        count: Number(d.count ?? 0),
    });
}
