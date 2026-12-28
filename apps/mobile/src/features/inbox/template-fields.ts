import type { Schemas } from '@/api/client';

import {
    emptyValues,
    isMediaHeader,
    shapeOf,
    type MediaHeaderKind,
    type ParamValues,
} from '@/features/templates/params';
import {
    readSlot,
    sentenceOf,
    templateSlots,
    withOwnFiles,
    writeSlot,
} from '@/features/templates/slots';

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

/** The values that answer themselves: the customer's data, the template's own files. */
export function prefill(
    t: Schemas['Template'],
    fields: readonly ContactField[],
): ParamValues {
    const { named } = shapeOf(t);
    let out = withOwnFiles(t, emptyValues());
    for (const s of templateSlots(t)) {
        if (s.place !== 'header' && s.place !== 'body') continue;
        const value = fieldFor(s.variable, s.text, named, fields);
        if (value) out = writeSlot(out, s.id, value);
    }
    return out;
}

export type TemplateStep = {
    /** As in `issuesOf`: "media", "body:name", "card:0:button:1", "coupon". */
    key: string;
    kind:
        | 'media'
        | 'location'
        | 'header'
        | 'body'
        | 'button'
        | 'otp'
        | 'expiration'
        | 'coupon';
    /** The card's number (from 0) of a carousel. */
    card?: number;
    /** The variable's name, or the button's position. */
    name: string;
    /** The words around the value, so it is clear what belongs there. */
    context: string;
    /** What kind of file it is. */
    file?: MediaHeaderKind;
};

/** What has to be filled in, one thing at a time, in reading order. */
export function templateSteps(t: Schemas['Template']): TemplateStep[] {
    const shape = shapeOf(t);
    const slots = templateSlots(t).map((s): TemplateStep => ({
        key: s.id,
        kind: s.place,
        card: s.card,
        name: s.place === 'button' ? s.id.split(':').pop()! : s.variable,
        context:
            s.place === 'button'
                ? s.text
                : sentenceOf(s.text, s.variable)
                      .map((p) => ('text' in p ? p.text : `{{${p.variable}}}`))
                      .join('')
                      .trim(),
    }));
    const bare = (
        key: string,
        kind: TemplateStep['kind'],
        more?: Partial<TemplateStep>,
    ): TemplateStep => ({ key, kind, name: '', context: '', ...more });
    const out: TemplateStep[] = [];
    if (isMediaHeader(shape.header))
        out.push(bare('media', 'media', { file: shape.header }));
    if (shape.header === 'location') out.push(bare('location', 'location'));
    out.push(...slots.filter((s) => s.card === undefined));
    // An authentication template takes its code and nothing else.
    if (shape.otp.length) return out;
    if (shape.lto) out.push(bare('expiration', 'expiration'));
    if (shape.copyCode.length) out.push(bare('coupon', 'coupon'));
    shape.cards.forEach((c, card) => {
        out.push(
            bare(`card:${card}:media`, 'media', { card, file: c.header }),
            ...slots.filter((s) => s.card === card),
        );
    });
    return out;
}

/** The value of a step that is a text or a file's name. */
export function stepValue(s: TemplateStep, v: ParamValues): string {
    switch (s.kind) {
        case 'media':
            return (
                (s.card === undefined
                    ? v.mediaName
                    : v.cards[s.card]?.mediaName) ?? ''
            );
        case 'location':
        case 'expiration':
            return '';
        case 'coupon':
            return v.coupon;
        default:
            return readSlot(v, s.key);
    }
}

/** With the text of a step. */
export function withStepValue(
    s: TemplateStep,
    v: ParamValues,
    value: string,
): ParamValues {
    switch (s.kind) {
        case 'media':
        case 'location':
        case 'expiration':
            return v;
        case 'coupon':
            return { ...v, coupon: value };
        default:
            return writeSlot(v, s.key, value);
    }
}
