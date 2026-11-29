import type { Schemas } from '@/api/client';
import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import {
    createBody,
    displayName,
    emptyForm,
    formatPhone,
    formFromContact,
    hasErrors,
    historyOf,
    messageTarget,
    normalizePhone,
    updateBody,
    validateForm,
} from '@/features/contacts/helpers';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const contact = (over: Partial<Schemas['Contact']> = {}): Schemas['Contact'] =>
    ({
        id: 'c1',
        phone: '+905321234567',
        name: 'Ayşe Yılmaz',
        profile_name: 'Ayşe',
        email: null,
        attributes: { city: 'İzmir' },
        tags: [{ id: 't1', name: 'VIP', color: '#f00' }],
        group_ids: [],
        opted_out: false,
        source: 'manual',
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
        consent: {} as never,
        var1: 'gold',
        ...over,
    }) as Schemas['Contact'];

const conv = (
    id: string,
    contactId: string,
    status: 'open' | 'closed',
    at: string,
) => ({ id, status, last_message_at: at, contact: { id: contactId } }) as never;

describe('phone numbers', () => {
    it.each([
        ['+90 532 123 45 67', '+905321234567'],
        ['0090 (532) 123-45-67', '+905321234567'],
        ['+1.415.555.0100', '+14155550100'],
    ])('%s → %s', (input, out) => {
        expect(normalizePhone(input)).toBe(out);
    });

    it.each(['05321234567', '+0123456789', '+90', 'abc', ''])(
        'refuses %s (no country code or not a number)',
        (input) => expect(normalizePhone(input)).toBeNull(),
    );

    it('formats Turkish numbers in groups', () => {
        expect(formatPhone('+905321234567')).toBe('+90 532 123 45 67');
        expect(formatPhone('+14155550100')).toBe('+14155550100');
    });
});

describe('contact form', () => {
    it('validates phone (new only), e-mail and field keys', () => {
        const f = {
            ...emptyForm(),
            phone: '123',
            email: 'nope',
            attributes: [
                { key: 'ok_key', value: '1' },
                { key: 'bad key', value: '2' },
            ],
        };
        expect(validateForm(f, true)).toEqual({
            phone: 'invalid',
            email: 'invalid',
            attributes: [1],
        });
        expect(
            validateForm({ ...f, email: '', attributes: [] }, false),
        ).toEqual({});
        expect(hasErrors({})).toBe(false);
    });

    it('builds the create body without empty values', () => {
        expect(
            createBody({
                ...emptyForm(),
                phone: '+90 532 123 45 67',
                name: ' Ayşe ',
                tags: ['t1'],
                attributes: [
                    { key: 'city', value: 'İzmir' },
                    { key: ' ', value: 'dropped' },
                ],
                vars: { ...emptyForm().vars, var2: 'x' },
            }),
        ).toEqual({
            phone: '+905321234567',
            name: 'Ayşe',
            tags: ['t1'],
            attributes: { city: 'İzmir' },
            var2: 'x',
        });
    });

    it('sends only what changed when editing', () => {
        const before = formFromContact(contact());
        expect(updateBody(before, before)).toEqual({});
        expect(
            updateBody(before, {
                ...before,
                name: 'Ayşe K.',
                tags: ['t1', 't2'],
                vars: { ...before.vars, var1: '' },
            }),
        ).toEqual({ name: 'Ayşe K.', tags: ['t1', 't2'], var1: '' });
        // Same tags in another order are no change; attributes go whole.
        expect(
            updateBody(
                { ...before, tags: ['a', 'b'] },
                {
                    ...before,
                    tags: ['b', 'a'],
                    attributes: [
                        ...before.attributes,
                        { key: 'k', value: 'v' },
                    ],
                },
            ),
        ).toEqual({ attributes: { city: 'İzmir', k: 'v' } });
    });
});

describe('history and the message action', () => {
    const list = [
        conv('a', 'c1', 'closed', '2026-11-02T00:00:00Z'),
        conv('b', 'other', 'open', '2026-11-05T00:00:00Z'),
        conv('c', 'c1', 'open', '2026-11-03T00:00:00Z'),
    ];

    it('keeps only the contact’s conversations, newest first', () => {
        expect(historyOf('c1', list).map((c) => c.id)).toEqual(['c', 'a']);
    });

    it('opens the open conversation, else the newest, else a new one', () => {
        expect(messageTarget('c1', historyOf('c1', list))).toEqual({
            kind: 'conversation',
            id: 'c',
        });
        expect(
            messageTarget('c1', [conv('a', 'c1', 'closed', '2026-01-01')]),
        ).toEqual({ kind: 'conversation', id: 'a' });
        expect(messageTarget('c1', [])).toEqual({
            kind: 'new',
            contactId: 'c1',
        });
    });

    it('names a contact by name, profile name or number', () => {
        expect(displayName(contact())).toBe('Ayşe Yılmaz');
        expect(displayName(contact({ name: '' }))).toBe('Ayşe');
        expect(displayName(contact({ name: '', profile_name: '' }))).toBe(
            '+90 532 123 45 67',
        );
    });
});

describe('the contact limit', () => {
    it('is explained with the numbers and never mentions billing', () => {
        const err = new ApiError(409, 'PLAN_LIMIT_REACHED', 'limit', 'r', [
            { field: 'limit', code: 'contacts', message: '500' },
            { field: 'current', code: 'contacts', message: '500' },
        ]);
        for (const lang of ['en', 'tr'] as const) {
            const msg = errorMessage(
                createTranslator(dictionaries[lang], lang),
                err,
            );
            expect(msg).toContain('500');
            expect(msg).not.toMatch(/bill|plan|fatura|ödeme|upgrade|yükselt/i);
        }
    });
});
