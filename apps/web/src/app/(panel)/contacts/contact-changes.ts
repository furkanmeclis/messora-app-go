import type { Contact } from '@/lib/types';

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

type ListChange = { add: string[]; remove: string[] };

/** What was changed since the form was opened, and nothing else. */
export type ContactChanges = Partial<Record<(typeof TEXTS)[number], string>> & {
    /** A custom field's new value; null removes the field. */
    attributes?: Record<string, string | null>;
    tags?: ListChange;
    group_ids?: ListChange;
};

export function contactValues(c: Contact): ContactValues {
    const out = {
        attributes: c.attributes,
        tags: c.tags.map((t) => t.name),
        group_ids: c.group_ids,
    } as ContactValues;
    for (const k of TEXTS) out[k] = c[k] ?? '';
    return out;
}

function listChange(from: string[], to: string[]): ListChange | undefined {
    const add = to.filter((x) => !from.includes(x));
    const remove = from.filter((x) => !to.includes(x));
    return add.length + remove.length > 0 ? { add, remove } : undefined;
}

export function contactChanges(
    from: ContactValues,
    to: ContactValues,
): ContactChanges {
    const out: ContactChanges = {};
    for (const k of TEXTS) if (to[k] !== from[k]) out[k] = to[k];
    const attributes: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(to.attributes))
        if (from.attributes[k] !== v) attributes[k] = v;
    for (const k of Object.keys(from.attributes))
        if (!(k in to.attributes)) attributes[k] = null;
    if (Object.keys(attributes).length > 0) out.attributes = attributes;
    const tags = listChange(from.tags, to.tags);
    if (tags) out.tags = tags;
    const groups = listChange(from.group_ids, to.group_ids);
    if (groups) out.group_ids = groups;
    return out;
}

/**
 * The API's PATCH body for these changes. It replaces custom fields, tags
 * and groups as a whole, so they are put onto what the contact has now.
 */
export function contactPatch(
    changes: ContactChanges,
    now: ContactValues,
): Partial<ContactValues> {
    const { attributes, tags, group_ids, ...texts } = changes;
    const apply = (list: string[], c: ListChange) => [
        ...list.filter((x) => !c.remove.includes(x) && !c.add.includes(x)),
        ...c.add,
    ];
    return {
        ...texts,
        ...(attributes && {
            attributes: Object.fromEntries(
                Object.entries({ ...now.attributes, ...attributes }).filter(
                    (e): e is [string, string] => e[1] !== null,
                ),
            ),
        }),
        ...(tags && { tags: apply(now.tags, tags) }),
        ...(group_ids && { group_ids: apply(now.group_ids, group_ids) }),
    };
}
