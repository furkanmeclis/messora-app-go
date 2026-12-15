import type { Translate } from '@/i18n/translate';
import type { Schemas } from '@/api/client';

import { contactAddress, contactLabel } from './label';

/**
 * Pure helpers of the contacts module (forms, phone numbers, history),
 * free of React so they are unit-tested on their own.
 */

export type Contact = Schemas['Contact'];
export type Conversation = Schemas['Conversation'];

/**
 * A typed phone number in E.164 ("+905321234567"), or null when it cannot
 * be one. Spaces, dashes, dots and brackets are dropped; a leading "00"
 * becomes "+". Numbers without a country code are refused rather than
 * guessed: the API stores numbers as WhatsApp sees them.
 */
export function normalizePhone(input: string): string | null {
    let s = input.trim().replace(/[\s\-().]/g, '');
    // A full number pasted after the country code the field starts with.
    s = s.slice(Math.max(0, s.lastIndexOf('+')));
    if (s.startsWith('00')) s = '+' + s.slice(2);
    // "+90 0532 …": the national 0 does not belong after the country code.
    if (/^\+900\d{10}$/.test(s)) s = '+90' + s.slice(4);
    if (!/^\+[1-9]\d{6,14}$/.test(s)) return null;
    return s;
}

const DIAL_CODES: Record<string, string> = {
    TR: '90',
    DE: '49',
    AT: '43',
    CH: '41',
    FR: '33',
    BE: '32',
    NL: '31',
    IT: '39',
    ES: '34',
    PT: '351',
    GB: '44',
    IE: '353',
    US: '1',
    CA: '1',
    GR: '30',
    BG: '359',
    RO: '40',
    PL: '48',
    AZ: '994',
    SA: '966',
    AE: '971',
    QA: '974',
    KW: '965',
};

/** What a new contact's phone field starts with: the phone's own country. */
export function phonePrefix(region: string | null | undefined): string {
    const code = DIAL_CODES[region?.toUpperCase() ?? ''];
    return code ? `+${code} ` : '+';
}

/** Tags are the same whatever their case, as the API compares them. */
export function sameTag(a: string, b: string): boolean {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** "+905321234567" → "+90 532 123 45 67" for Turkish numbers, else spaced. */
export function formatPhone(e164: string): string {
    const m = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(e164);
    if (m) return `+90 ${m[1]} ${m[2]} ${m[3]} ${m[4]}`;
    return e164;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELD_KEY = /^[A-Za-z0-9_]{1,64}$/;

export const VAR_KEYS = ['var1', 'var2', 'var3', 'var4', 'var5'] as const;
export type VarKey = (typeof VAR_KEYS)[number];

export type ContactForm = {
    phone: string;
    name: string;
    email: string;
    /** The tags' names: that is what the API takes (new ones too). */
    tags: string[];
    attributes: { key: string; value: string }[];
    vars: Record<VarKey, string>;
};

export type FormErrors = Partial<{
    phone: 'invalid';
    email: 'invalid';
    /** Index of each attribute row with a bad key. */
    attributes: number[];
}>;

export function emptyForm(): ContactForm {
    return {
        phone: '',
        name: '',
        email: '',
        tags: [],
        attributes: [],
        vars: { var1: '', var2: '', var3: '', var4: '', var5: '' },
    };
}

export function formFromContact(c: Contact): ContactForm {
    return {
        phone: c.phone,
        name: c.name,
        email: c.email ?? '',
        tags: c.tags.map((t) => t.name),
        attributes: Object.entries(c.attributes ?? {})
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => ({ key, value })),
        vars: {
            var1: c.var1 ?? '',
            var2: c.var2 ?? '',
            var3: c.var3 ?? '',
            var4: c.var4 ?? '',
            var5: c.var5 ?? '',
        },
    };
}

/** Field errors; an empty object means the form can be sent. */
export function validateForm(f: ContactForm, isNew: boolean): FormErrors {
    const errors: FormErrors = {};
    if (isNew && !normalizePhone(f.phone)) errors.phone = 'invalid';
    if (f.email.trim() && !EMAIL.test(f.email.trim())) errors.email = 'invalid';
    const bad = f.attributes
        .map((a, i) => (a.key.trim() && !FIELD_KEY.test(a.key.trim()) ? i : -1))
        .filter((i) => i >= 0);
    if (bad.length) errors.attributes = bad;
    return errors;
}

export function hasErrors(e: FormErrors): boolean {
    return Object.keys(e).length > 0;
}

function attributesOf(f: ContactForm): Record<string, string> {
    const out: Record<string, string> = {};
    for (const a of f.attributes) {
        const k = a.key.trim();
        if (k) out[k] = a.value.trim();
    }
    return out;
}

/** The body of POST /contacts. */
export function createBody(f: ContactForm): Schemas['CreateContactRequest'] {
    const body: Schemas['CreateContactRequest'] = {
        phone: normalizePhone(f.phone) ?? f.phone.trim(),
    };
    if (f.name.trim()) body.name = f.name.trim();
    if (f.email.trim()) body.email = f.email.trim();
    if (f.tags.length) body.tags = f.tags;
    const attrs = attributesOf(f);
    if (Object.keys(attrs).length) body.attributes = attrs;
    for (const k of VAR_KEYS) if (f.vars[k].trim()) body[k] = f.vars[k].trim();
    return body;
}

const sameSet = (a: string[], b: string[]) =>
    a.length === b.length && a.every((x) => b.some((y) => sameTag(x, y)));

const sameRecord = (a: Record<string, string>, b: Record<string, string>) => {
    const ka = Object.keys(a);
    return (
        ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
    );
};

/**
 * The body of PATCH /contacts/{id}: only what changed (an empty object
 * means nothing to save). Attributes are sent whole when any changed.
 */
export function updateBody(
    before: ContactForm,
    after: ContactForm,
): Schemas['UpdateContactRequest'] {
    const body: Schemas['UpdateContactRequest'] = {};
    if (after.name.trim() !== before.name.trim()) body.name = after.name.trim();
    if (after.email.trim() !== before.email.trim())
        body.email = after.email.trim();
    if (!sameSet(after.tags, before.tags)) body.tags = after.tags;
    const a = attributesOf(after);
    if (!sameRecord(a, attributesOf(before))) body.attributes = a;
    for (const k of VAR_KEYS)
        if (after.vars[k].trim() !== before.vars[k].trim())
            body[k] = after.vars[k].trim();
    return body;
}

/**
 * The contact's conversations among those a search by phone returned
 * (the search also matches other contacts), newest first.
 */
export function historyOf(
    contactId: string,
    conversations: Conversation[],
): Conversation[] {
    return conversations
        .filter((c) => c.contact.id === contactId)
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}

/** Where "Message" goes: the open conversation, else a new one. */
export function messageTarget(
    contactId: string,
    history: Conversation[],
): { kind: 'conversation'; id: string } | { kind: 'new'; contactId: string } {
    const open = history.find((c) => c.status === 'open') ?? history[0];
    return open
        ? { kind: 'conversation', id: open.id }
        : { kind: 'new', contactId };
}

/** The number as people write it, or the @username of someone without one. */
export function formatAddress(
    c: Pick<Contact, 'phone' | 'wa_username'>,
): string {
    return c.phone ? formatPhone(c.phone) : contactAddress(c);
}

/**
 * The name to show: saved name, WhatsApp profile name, the number, the
 * @username or "WhatsApp user".
 */
export function displayName(
    t: Translate,
    c: Pick<Contact, 'name' | 'profile_name' | 'phone' | 'wa_username'>,
) {
    return contactLabel(t, { ...c, phone: formatPhone(c.phone) });
}
