import type { Translate } from '@/i18n/translate';

import { CONTACT_FIELDS } from './params';

/** A contact field's name: "First name", or "Custom field: city". */
export function fieldLabel(t: Translate, field: string): string {
    if (field.startsWith('attr:')) return field.slice(5);
    const known = CONTACT_FIELDS.find((f) => f === field);
    return known ? t(`params.fields.${known}`) : field;
}

/** Fields a person wants most: offered with one tap. */
export const QUICK_FIELDS = ['first_name', 'name', 'phone'] as const;

/**
 * The contact field a named variable clearly means ("first_name"), so it
 * is filled in already. Numbered variables say nothing about themselves.
 */
export function suggestedField(
    variable: string,
    attributes: readonly string[] = [],
): string | undefined {
    const v = variable.toLowerCase();
    if ((CONTACT_FIELDS as readonly string[]).includes(v)) return v;
    const attr = attributes.find((a) => a.toLowerCase() === v);
    return attr ? `attr:${attr}` : undefined;
}
