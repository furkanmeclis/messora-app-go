import type { Schemas } from '@/api/client';
import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import {
    createBody,
    displayName,
    emptyForm,
    formatAddress,
    formatPhone,
    formFromContact,
    hasErrors,
    historyOf,
    messageTarget,
    normalizePhone,
    phonePrefix,
    updateBody,
    validateForm,
} from '@/features/contacts/helpers';
import {
    BULK_MAX_IDS,
    NO_SELECTION,
    allSelected,
    bulkTagSteps,
    bulkTarget,
    isSelected,
    selectedCount,
    selectedLoaded,
    selectionReducer,
    singleSelected,
    toVCard,
} from '@/features/contacts/selection';
import { exportFilename, exportQuery } from '@/features/contacts/export';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const tr = createTranslator(dictionaries.tr, 'tr');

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
        ['+90 +49 151 23456789', '+4915123456789'],
        ['+90 0532 123 45 67', '+905321234567'],
    ])('%s → %s', (input, out) => {
        expect(normalizePhone(input)).toBe(out);
    });

    it.each(['05321234567', '+0123456789', '+90', 'abc', ''])(
        'refuses %s (no country code or not a number)',
        (input) => expect(normalizePhone(input)).toBeNull(),
    );

    it('starts a new number with the phone’s country', () => {
        expect(phonePrefix('TR')).toBe('+90 ');
        expect(phonePrefix('XX')).toBe('+');
        expect(phonePrefix(null)).toBe('+');
        expect(normalizePhone(phonePrefix('TR'))).toBeNull();
    });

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
        // The API takes tag names; an id would become a tag named like it.
        expect(before.tags).toEqual(['VIP']);
        expect(updateBody(before, before)).toEqual({});
        expect(
            updateBody(before, {
                ...before,
                name: 'Ayşe K.',
                tags: ['VIP', 'Bayi'],
                vars: { ...before.vars, var1: '' },
            }),
        ).toEqual({ name: 'Ayşe K.', tags: ['VIP', 'Bayi'], var1: '' });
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
        expect(displayName(tr, contact())).toBe('Ayşe Yılmaz');
        expect(displayName(tr, contact({ name: '' }))).toBe('Ayşe');
        expect(displayName(tr, contact({ name: '', profile_name: '' }))).toBe(
            '+90 532 123 45 67',
        );
    });

    it('names someone without a phone by @username, else as a WhatsApp user', () => {
        const hidden = contact({
            name: '',
            profile_name: '',
            phone: '',
            wa_user_id: 'TR.u1x9',
            wa_username: 'ayse.d',
        });
        expect(displayName(tr, hidden)).toBe('@ayse.d');
        expect(formatAddress(hidden)).toBe('@ayse.d');
        expect(displayName(tr, { ...hidden, wa_username: '' })).toBe(
            'WhatsApp kullanıcısı',
        );
        const card = toVCard(tr, [hidden]);
        expect(card).toContain('FN:@ayse.d');
        expect(card).not.toContain('TEL');
    });
});

describe('the contact limit', () => {
    it('says how many people of a campaign would be new', () => {
        const err = new ApiError(409, 'PLAN_LIMIT_REACHED', 'limit', 'r', [
            { field: 'limit', code: 'contacts', message: '500' },
            { field: 'current', code: 'contacts', message: '480' },
            { field: 'new_contacts', code: 'contacts', message: '37' },
        ]);
        for (const lang of ['en', 'tr'] as const) {
            const msg = errorMessage(
                createTranslator(dictionaries[lang], lang),
                err,
            );
            for (const n of ['500', '480', '37']) expect(msg).toContain(n);
            expect(msg).not.toMatch(/bill|plan|fatura|ödeme|upgrade|yükselt/i);
        }
    });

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

describe('selection', () => {
    const a = contact({ id: 'a' });
    const b = contact({ id: 'b', name: 'Mehmet; Kaya', email: 'm@x.co' });
    const loaded = [a, b];
    const start = selectionReducer(NO_SELECTION, { type: 'start', id: 'a' });

    it('starts, toggles, clears and exits', () => {
        expect(start).toEqual({ active: true, all: false, ids: ['a'] });
        expect(selectionReducer(NO_SELECTION, { type: 'start' }).ids).toEqual(
            [],
        );
        const two = selectionReducer(start, { type: 'toggle', id: 'b' });
        expect(two.ids).toEqual(['a', 'b']);
        expect(selectionReducer(two, { type: 'toggle', id: 'a' }).ids).toEqual([
            'b',
        ]);
        // Toggling outside the mode does nothing.
        expect(
            selectionReducer(NO_SELECTION, { type: 'toggle', id: 'a' }),
        ).toBe(NO_SELECTION);
        expect(selectionReducer(two, { type: 'clear' })).toEqual({
            active: true,
            all: false,
            ids: [],
        });
        expect(selectionReducer(two, { type: 'exit' })).toBe(NO_SELECTION);
    });

    it('counts and checks rows, also after select all', () => {
        expect(selectedCount(start, 10)).toBe(1);
        expect(isSelected(start, 'a')).toBe(true);
        expect(isSelected(start, 'b')).toBe(false);
        const all = selectionReducer(start, { type: 'selectAll' });
        expect(allSelected(all, 10)).toBe(true);
        expect(selectedCount(all, 10)).toBe(10);
        const minus = selectionReducer(all, { type: 'toggle', id: 'b' });
        expect(isSelected(minus, 'b')).toBe(false);
        expect(isSelected(minus, 'a')).toBe(true);
        expect(selectedCount(minus, 10)).toBe(9);
        expect(allSelected(minus, 10)).toBe(false);
        expect(selectedCount(NO_SELECTION, 10)).toBe(0);
        // Every row picked by hand counts as all.
        const both = selectionReducer(start, { type: 'toggle', id: 'b' });
        expect(allSelected(both, 2)).toBe(true);
    });

    it('finds the single contact and the loaded rows', () => {
        expect(singleSelected(start, loaded, 2)?.id).toBe('a');
        const both = selectionReducer(start, { type: 'toggle', id: 'b' });
        expect(singleSelected(both, loaded, 2)).toBeUndefined();
        const all = selectionReducer(start, { type: 'selectAll' });
        expect(selectedLoaded(all, loaded).map((c) => c.id)).toEqual([
            'a',
            'b',
        ]);
    });

    it('targets ids, or the filter minus the unticked rows', () => {
        expect(bulkTarget(NO_SELECTION, {})).toBeNull();
        expect(
            bulkTarget(selectionReducer(start, { type: 'clear' }), {}),
        ).toBeNull();
        expect(bulkTarget(start, { q: 'x' })).toEqual({ ids: ['a'] });
        const all = selectionReducer(start, { type: 'selectAll' });
        expect(bulkTarget(all, { q: ' ay ', tagId: 't1' })).toEqual({
            filter: { q: 'ay', tag_id: 't1' },
        });
        const minus = selectionReducer(all, { type: 'toggle', id: 'b' });
        expect(bulkTarget(minus, {})).toEqual({
            filter: {},
            exclude_ids: ['b'],
        });
        const many = {
            active: true,
            all: false,
            ids: Array.from({ length: BULK_MAX_IDS + 1 }, (_, i) => `c${i}`),
        };
        expect(bulkTarget(many, {})).toBeNull();
    });

    it('select all is not nothing while the total is unknown', () => {
        const all = selectionReducer(start, { type: 'selectAll' });
        expect(selectedCount(all, undefined)).toBeUndefined();
        expect(allSelected(all, undefined)).toBe(true);
        expect(bulkTarget(all, {})).toEqual({ filter: {} });
    });

    it('applies one tag per request, the filtered tag last', () => {
        const tags = [
            { id: 't1', name: 'VIP' },
            { id: 't2', name: 'Bayi' },
        ];
        expect(
            bulkTagSteps(
                { mode: 'add', names: ['vip', 'Bayi', 'Fuar'] },
                tags,
                't1',
            ),
        ).toEqual([
            { action: 'add_tag', tag_id: 't1' },
            { action: 'add_tag', tag_id: 't2' },
            { action: 'add_tag', tag_name: 'Fuar' },
        ]);
        // Removing t1 first would leave the filter (tag t1) without matches.
        expect(
            bulkTagSteps(
                { mode: 'remove', names: ['VIP', 'Bayi', 'Fuar'] },
                tags,
                't1',
            ),
        ).toEqual([
            { action: 'remove_tag', tag_id: 't2' },
            { action: 'remove_tag', tag_id: 't1' },
        ]);
    });

    it('exports the list as filtered, in a dated file', () => {
        expect(exportQuery({})).toEqual({ format: 'csv' });
        expect(exportQuery({ q: ' ay ', tagId: 't1' })).toEqual({
            format: 'csv',
            q: 'ay',
            tag_id: 't1',
        });
        expect(exportQuery({ q: 'x'.repeat(120) }).q).toHaveLength(100);
        expect(exportFilename(new Date(2026, 11, 3))).toBe(
            'messora-contacts-2026-12-03.csv',
        );
    });

    it('writes vCards with escaped values', () => {
        const card = toVCard(tr, [b]);
        expect(card).toContain('BEGIN:VCARD\r\nVERSION:3.0');
        expect(card).toContain('FN:Mehmet\\; Kaya');
        expect(card).toContain('TEL;TYPE=CELL:+905321234567');
        expect(card).toContain('EMAIL:m@x.co');
        expect(toVCard(tr, [a, b]).match(/BEGIN:VCARD/g)).toHaveLength(2);
        expect(
            toVCard(tr, [contact({ name: '', profile_name: '' })]),
        ).toContain('FN:+905321234567');
    });
});
