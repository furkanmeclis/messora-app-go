import type { Schemas } from '@/api/client';

import type { TemplateValues } from './template-params';
import { parseComponents, slotsOf, type TemplateSlots } from './templates';

/**
 * The customer's own data for a template's values: what can be picked for
 * each value, and which values fill themselves.
 */
export type FieldContact = Pick<Schemas['Contact'], 'name' | 'phone'> &
    Partial<
        Pick<
            Schemas['Contact'],
            | 'profile_name'
            | 'email'
            | 'var1'
            | 'var2'
            | 'var3'
            | 'var4'
            | 'var5'
            | 'attributes'
        >
    >;

export type ContactField = {
    /** first_name, name, phone, email, var1 … or an attribute's name. */
    key: string;
    /** An attribute is called by its own name. */
    custom: boolean;
    value: string;
};

/** Meta refuses line breaks, tabs and long gaps in a value. */
export function cleanValue(v: string): string {
    return v.replace(/\s+/g, ' ').trim();
}

/** The customer's fields that have a value, the usual ones first. */
export function contactFields(
    c: FieldContact | null | undefined,
): ContactField[] {
    if (!c) return [];
    const name = cleanValue(c.name || c.profile_name || '');
    const out: ContactField[] = [];
    const add = (
        key: string,
        value: string | null | undefined,
        custom = false,
    ) => {
        const v = cleanValue(value ?? '');
        if (v && !out.some((f) => f.key === key))
            out.push({ key, value: v, custom });
    };
    // A contact without a name often carries its number there.
    if (name && !/^\+?[\d\s()-]+$/.test(name)) {
        add('first_name', name.split(' ')[0]);
        if (name.includes(' ')) add('name', name);
    }
    add('phone', c.phone);
    add('email', c.email);
    for (const k of ['var1', 'var2', 'var3', 'var4', 'var5'] as const)
        add(k, c[k]);
    for (const [k, v] of Object.entries(c.attributes ?? {})) add(k, v, true);
    return out;
}

const NAMES: Record<string, string> = {
    name: 'name',
    full_name: 'name',
    fullname: 'name',
    customer_name: 'first_name',
    first_name: 'first_name',
    firstname: 'first_name',
    ad: 'first_name',
    isim: 'first_name',
    ad_soyad: 'name',
    phone: 'phone',
    phone_number: 'phone',
    telefon: 'phone',
    email: 'email',
    e_mail: 'email',
    eposta: 'email',
};

/** "Hello {{1}}" wants the first name, "Dear {{1}}" the whole one. */
const CASUAL =
    /(?:^|[^\p{L}])(?:merhaba|selam|hi|hello|hey|hallo|hej|bonjour|salut|ciao|hola|buongiorno|guten tag)[\s,]*$/iu;
const FORMAL =
    /(?:^|[^\p{L}])(?:sayın|dear|liebe[rs]?|sehr geehrte[rs]?|cher|chère|gentile|caro|cara|estimad[oa]|querid[oa])[\s,]*$/iu;

function fieldFor(
    variable: string,
    text: string,
    named: boolean,
    fields: readonly ContactField[],
): string {
    const get = (key: string) => fields.find((f) => f.key === key)?.value ?? '';
    const person = (key: string) =>
        get(key) || get(key === 'name' ? 'first_name' : 'name');
    if (named) {
        const key = variable.toLowerCase();
        const known = NAMES[key];
        if (known === 'name' || known === 'first_name') return person(known);
        if (known) return get(known);
        return (
            fields.find(
                (f) => f.key.toLowerCase().replace(/[\s-]+/g, '_') === key,
            )?.value ?? ''
        );
    }
    const at = text.search(new RegExp(`\\{\\{\\s*${variable}\\s*\\}\\}`));
    if (at < 0) return '';
    const before = text.slice(0, at).replace(/[*_~]+$/, '');
    if (CASUAL.test(before)) return person('first_name');
    if (FORMAL.test(before)) return person('name');
    return '';
}

/** The values the customer's data answers on its own. */
export function prefill(
    t: Schemas['Template'],
    fields: readonly ContactField[],
): TemplateValues {
    const slots = slotsOf(t);
    const p = parseComponents(t.components);
    const fill = (keys: string[], text: string) =>
        Object.fromEntries(
            keys
                .map((k) => [k, fieldFor(k, text, slots.named, fields)])
                .filter(([, v]) => v),
        ) as Record<string, string>;
    return {
        header: fill(slots.header, p.header ?? ''),
        body: fill(slots.body, p.body),
        buttons: {},
    };
}

export type TemplateStep = {
    /** As in `fieldErrors`: "header.1", "body.name", "button.0". */
    key: string;
    kind: 'media' | 'header' | 'body' | 'button';
    /** The variable's name, or the button's position. */
    name: string;
    /** The words around the value, so it is clear what belongs there. */
    context: string;
};

const around = (text: string, variable: string): string => {
    const m = new RegExp(`\\{\\{\\s*${variable}\\s*\\}\\}`).exec(text);
    if (!m) return '';
    const before = text.slice(0, m.index).split('\n').pop() ?? '';
    const after = text.slice(m.index + m[0].length).split('\n')[0] ?? '';
    const cut = (s: string, from: 'start' | 'end') => {
        if (s.length <= 28) return s;
        return from === 'start'
            ? `…${s.slice(-28).replace(/^\S*\s/, '')}`
            : `${s.slice(0, 28).replace(/\s\S*$/, '')}…`;
    };
    return `${cut(before, 'start')}{{${variable}}}${cut(after, 'end')}`.trim();
};

/** What has to be filled in, one thing at a time, in reading order. */
export function templateSteps(
    t: Schemas['Template'],
    slots: TemplateSlots,
): TemplateStep[] {
    const p = parseComponents(t.components);
    const out: TemplateStep[] = [];
    if (slots.headerMediaKind)
        out.push({ key: 'header.media', kind: 'media', name: '', context: '' });
    for (const k of slots.header)
        out.push({
            key: `header.${k}`,
            kind: 'header',
            name: k,
            context: around(p.header ?? '', k),
        });
    for (const k of slots.body)
        out.push({
            key: `body.${k}`,
            kind: 'body',
            name: k,
            context: around(p.body, k),
        });
    for (const i of slots.urlButtons)
        out.push({
            key: `button.${i}`,
            kind: 'button',
            name: String(i),
            context: p.buttons[i]?.url ?? '',
        });
    return out;
}

/** The value of a step, from the values being filled. */
export function stepValue(s: TemplateStep, v: TemplateValues): string {
    switch (s.kind) {
        case 'media':
            return v.headerMedia?.name ?? '';
        case 'header':
            return v.header[s.name] ?? '';
        case 'body':
            return v.body[s.name] ?? '';
        case 'button':
            return v.buttons[Number(s.name)] ?? '';
    }
}

export function withStepValue(
    s: TemplateStep,
    v: TemplateValues,
    value: string,
): TemplateValues {
    switch (s.kind) {
        case 'media':
            return v;
        case 'header':
            return { ...v, header: { ...v.header, [s.name]: value } };
        case 'body':
            return { ...v, body: { ...v.body, [s.name]: value } };
        case 'button':
            return {
                ...v,
                buttons: { ...v.buttons, [Number(s.name)]: value },
            };
    }
}
