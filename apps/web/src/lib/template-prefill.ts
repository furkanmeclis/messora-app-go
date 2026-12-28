// What the reply composers know about the one customer a template goes to:
// which variables answer themselves, and which values are still missing.

import {
    CONTACT_FIELDS,
    fieldOf,
    fieldToken,
    initialValues,
    paramsFromValues,
    placeholdersIn,
    sampleValue,
    type ParamValues,
    type SampleContact,
    type TemplateShape,
} from './templates.ts';

/** Other names templates use for a contact field. */
const ALIASES: Record<string, string> = {
    full_name: 'name',
    fullname: 'name',
    customer_name: 'name',
    contact_name: 'name',
    firstname: 'first_name',
    customer_first_name: 'first_name',
    phone_number: 'phone',
    customer_phone: 'phone',
    email_address: 'email',
    customer_email: 'email',
};

/** The contact field a variable's own name points to, when the customer has
 * a value for it. Numbered variables ({{1}}) say nothing about themselves. */
function fieldFor(variable: string, contact: SampleContact) {
    const key = variable.toLowerCase();
    const attribute = Object.keys(contact.attributes ?? {}).find(
        (a) => a.toLowerCase() === key,
    );
    const field = (CONTACT_FIELDS as readonly string[]).includes(key)
        ? key
        : (ALIASES[key] ?? (attribute ? `attr:${attribute}` : undefined));
    if (!field || !fieldOf(fieldToken(field))) return undefined;
    return sampleValue(field, contact) ? field : undefined;
}

/** The first values of a template for a customer: variables named like a
 * contact field are linked to it, all others stay empty. */
export function prefilled(
    shape: TemplateShape,
    contact: SampleContact,
): ParamValues {
    const out = initialValues(shape);
    if (!shape.named) return out;
    const link = (vars: string[]) => {
        const r: Record<string, string> = {};
        for (const v of vars) {
            const field = fieldFor(v, contact);
            if (field) r[v] = fieldToken(field);
        }
        return r;
    };
    out.header = link(shape.headerVars);
    out.body = link(shape.bodyVars);
    out.cards = shape.cards.map((c, k) => ({
        ...out.cards[k],
        body: link(c.bodyVars),
        buttons: {},
    }));
    return out;
}

/** The linked contact fields this customer has no value for and that have
 * no replacement: the message could not be sent with them. */
export function missingFields(
    v: ParamValues,
    shape: TemplateShape,
    contact: SampleContact,
): string[] {
    const { fallback, ...params } = paramsFromValues(v, shape);
    const texts: string[] = [];
    const walk = (x: unknown) => {
        if (typeof x === 'string') texts.push(x);
        else if (x && typeof x === 'object') Object.values(x).forEach(walk);
    };
    walk(params);
    return [...new Set(texts.flatMap(placeholdersIn))].filter(
        (f) => !sampleValue(f, contact)?.trim() && !fallback?.[f]?.trim(),
    );
}
