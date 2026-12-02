import type { Translate } from './translate';

const CATEGORIES = [
    'marketing',
    'utility',
    'authentication',
    'authentication_international',
    'service',
] as const;
const TYPES = ['regular', 'free_customer_service', 'free_entry_point'] as const;

/** Meta's price category in the user's language (others as Meta sends them). */
export function pricingCategoryLabel(t: Translate, v: string): string {
    const key = v.toLowerCase().replaceAll('-', '_');
    const known = CATEGORIES.find((c) => c === key);
    return known ? t(`analytics.cost.categories.${known}`) : v || '—';
}

/** Whether Meta charged a message, and why not when it did not. */
export function pricingTypeLabel(t: Translate, v: string): string {
    const known = TYPES.find((c) => c === v.toLowerCase());
    return known ? t(`analytics.cost.types.${known}`) : v || '—';
}
