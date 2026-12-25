import type { Contact } from '@/lib/types';
import { changedFields } from '../../../lib/changed-fields.ts';

/** What the contact's edit form holds. */
export type ContactValues = {
    phone: string;
    name: string;
    email: string;
    var1: string;
    var2: string;
    var3: string;
    var4: string;
    var5: string;
    contact_type: string;
    attributes: Record<string, string>;
    tags: string[];
    group_ids: string[];
};

const TEXTS = [
    'phone',
    'name',
    'email',
    'var1',
    'var2',
    'var3',
    'var4',
    'var5',
    'contact_type',
] as const;

export function contactValues(c: Contact): ContactValues {
    const out = {
        attributes: c.attributes,
        tags: c.tags.map((t) => t.name),
        group_ids: c.group_ids,
    } as ContactValues;
    for (const k of TEXTS) out[k] = c[k] ?? '';
    return out;
}

/** Whether the form holds something else than it was opened with. */
export function contactChanged(
    from: ContactValues,
    to: ContactValues,
): boolean {
    // Custom fields come and go in any order.
    const plain = (v: ContactValues) =>
        JSON.stringify({
            ...v,
            attributes: Object.entries(v.attributes).sort(([a], [b]) =>
                a < b ? -1 : 1,
            ),
            tags: [...v.tags].sort(),
            group_ids: [...v.group_ids].sort(),
        });
    // One key order for both.
    return plain(from) !== plain({ ...from, ...to });
}

/**
 * The PATCH body for what was changed since the form was opened (from), and
 * nothing else. The API replaces custom fields, tags and groups as a whole,
 * so those changes are put onto what the contact has now.
 */
export function contactPatch(
    from: ContactValues,
    to: ContactValues,
    now: ContactValues,
): Partial<ContactValues> {
    const out = changedFields(from, to);
    if (out.attributes) {
        // Without the ones taken away here, with the ones changed here.
        out.attributes = Object.fromEntries([
            ...Object.entries(now.attributes).filter(
                ([k]) => !(k in from.attributes) || k in to.attributes,
            ),
            ...Object.entries(changedFields(from.attributes, to.attributes)),
        ]) as ContactValues['attributes'];
    }
    for (const k of ['tags', 'group_ids'] as const)
        if (out[k])
            out[k] = [
                ...now[k].filter(
                    (x) => to[k].includes(x) || !from[k].includes(x),
                ),
                ...to[k].filter(
                    (x) => !from[k].includes(x) && !now[k].includes(x),
                ),
            ];
    return out;
}
