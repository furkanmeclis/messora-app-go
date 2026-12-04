import type { Schemas } from '@/api/client';
import {
    emptyValues,
    metaComponents,
    missingSlots,
    templateParams,
} from '@/features/inbox/template-params';
import { slotsOf } from '@/features/inbox/templates';
import {
    adviceOf,
    buildComponents,
    canAddButton,
    createRequest,
    draftFromSaved,
    emptyDraft,
    insertVariable,
    isStandard,
    nextVariable,
    rejectionOf,
    sampleValues,
    statusTone,
    stepOf,
    type Draft,
    validateDraft,
    withFormat,
} from '@/features/templates/draft';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const t = createTranslator(dictionaries.en, 'en');
const ACC = '019a8c2e-4f1b-7a0f-9c3d-5e7a1000000f';

function draft(patch: Partial<Draft> = {}): Draft {
    return { ...emptyDraft(ACC), ...patch };
}

describe('template builder draft', () => {
    it('starts from the workspace defaults', () => {
        const d = emptyDraft(ACC, {
            language: 'en_US',
            category: 'UTILITY',
            footer: 'Messora',
        });
        expect(d).toMatchObject({
            language: 'en_US',
            category: 'UTILITY',
            footer: 'Messora',
            format: 'POSITIONAL',
            headerKind: 'NONE',
        });
        expect(emptyDraft(ACC)).toMatchObject({
            language: 'tr',
            category: 'MARKETING',
            footer: '',
        });
    });

    it('inserts the next variable', () => {
        expect(nextVariable('Hi', false)).toBe('1');
        expect(nextVariable('Hi {{1}} {{2}}', false)).toBe('3');
        expect(nextVariable('Hi {{name}}', true)).toBe('value_2');
        expect(nextVariable('', true)).toBe('name');
    });

    it('builds Meta components with examples, footer and buttons', () => {
        const d = draft({
            headerKind: 'TEXT',
            header: 'Order {{1}}',
            body: 'Hello {{1}}, your code is {{2}}',
            footer: ' Messora ',
            examples: { 'h:1': '#42', 'b:1': 'Ayşe', 'b:2': 'X1' },
            buttons: [
                {
                    key: 1,
                    type: 'URL',
                    text: 'Track',
                    value: 'https://x.co/t/{{1}}',
                    example: 'https://x.co/t/42',
                },
                {
                    key: 2,
                    type: 'PHONE_NUMBER',
                    text: 'Call',
                    value: '+90 532 000 00 00',
                    example: '',
                },
                {
                    key: 3,
                    type: 'COPY_CODE',
                    text: '',
                    value: 'WINTER',
                    example: '',
                },
            ],
        });
        expect(buildComponents(d)).toEqual([
            {
                type: 'HEADER',
                format: 'TEXT',
                text: 'Order {{1}}',
                example: { header_text: ['#42'] },
            },
            {
                type: 'BODY',
                text: 'Hello {{1}}, your code is {{2}}',
                example: { body_text: [['Ayşe', 'X1']] },
            },
            { type: 'FOOTER', text: 'Messora' },
            {
                type: 'BUTTONS',
                buttons: [
                    {
                        type: 'URL',
                        text: 'Track',
                        url: 'https://x.co/t/{{1}}',
                        example: ['https://x.co/t/42'],
                    },
                    {
                        type: 'PHONE_NUMBER',
                        text: 'Call',
                        phone_number: '+90 532 000 00 00',
                    },
                    { type: 'COPY_CODE', example: 'WINTER' },
                ],
            },
        ]);
        expect(validateDraft(t, { ...d, name: 'order_ready' })).toEqual({});
        expect(createRequest({ ...d, name: 'order_ready' })).toMatchObject({
            account_id: ACC,
            name: 'order_ready',
            parameter_format: 'POSITIONAL',
        });
    });

    it('names parameters of named templates', () => {
        const d = draft({
            format: 'NAMED',
            body: 'Hi {{name}}',
            examples: { 'b:name': 'Ayşe' },
        });
        expect(buildComponents(d)[0]).toEqual({
            type: 'BODY',
            text: 'Hi {{name}}',
            example: {
                body_text_named_params: [
                    { param_name: 'name', example: 'Ayşe' },
                ],
            },
        });
    });

    it('a media header carries the example handle', () => {
        const d = draft({ headerKind: 'IMAGE', body: 'Hi' });
        expect(validateDraft(t, { ...d, name: 'x' }).header).toBe(
            'Choose an example file for the header.',
        );
        expect(buildComponents({ ...d, headerHandle: 'h:1' })[0]).toEqual({
            type: 'HEADER',
            format: 'IMAGE',
            example: { header_handle: ['h:1'] },
        });
    });

    it('reports what Meta would reject', () => {
        const e = validateDraft(
            t,
            draft({
                account_id: '',
                name: 'Bad Name',
                body: 'Hi {{2}}',
                footer: 'x {{1}}',
                buttons: [
                    {
                        key: 1,
                        type: 'URL',
                        text: 'Go',
                        value: 'http://x.co/{{1}}/a',
                        example: '',
                    },
                ],
            }),
        );
        expect(e.account_id).toBe('Choose an account.');
        expect(e.name).toBeTruthy();
        expect(e.body).toMatch(/in order/);
        expect(e['example-b:2']).toBe('Meta needs an example value.');
        expect(e.footer).toBe('The footer cannot contain variables.');
        expect(e['button-0-value']).toBe(
            'Only one {{1}}, at the end of the address.',
        );
    });

    it('limits buttons per type', () => {
        const d = draft({
            buttons: [
                {
                    key: 1,
                    type: 'PHONE_NUMBER',
                    text: 'a',
                    value: '',
                    example: '',
                },
            ],
        });
        expect(canAddButton(d, 'PHONE_NUMBER')).toBe(false);
        expect(canAddButton(d, 'QUICK_REPLY')).toBe(true);
    });

    it('opens a saved draft; its own values win over the defaults', () => {
        const d = draftFromSaved(
            ACC,
            {
                name: 'welcome',
                language: 'en_US',
                category: 'UTILITY',
                components: [
                    {
                        type: 'BODY',
                        text: 'Hi {{1}}',
                        example: { body_text: [['Ayşe']] },
                    },
                    {
                        type: 'BUTTONS',
                        buttons: [{ type: 'QUICK_REPLY', text: 'Yes' }],
                    },
                ],
            },
            { language: 'tr', category: 'MARKETING', footer: 'Default' },
        );
        expect(d).toMatchObject({
            name: 'welcome',
            language: 'en_US',
            category: 'UTILITY',
            body: 'Hi {{1}}',
            footer: '',
            examples: { 'b:1': 'Ayşe' },
        });
        expect(d.buttons).toEqual([
            expect.objectContaining({ type: 'QUICK_REPLY', text: 'Yes' }),
        ]);
        expect(sampleValues(d)).toEqual({ header: {}, body: { 1: 'Ayşe' } });
    });

    it('knows which drafts the app can edit', () => {
        expect(isStandard([{ type: 'BODY', text: 'x' }])).toBe(true);
        expect(isStandard([{ type: 'CAROUSEL', cards: [] }])).toBe(true);
        expect(
            isStandard([
                { type: 'BODY', text: 'x' },
                {
                    type: 'CAROUSEL',
                    cards: [{ components: [{ type: 'BODY', text: 'c' }] }],
                },
            ]),
        ).toBe(false);
        expect(isStandard([{ type: 'HEADER', format: 'LOCATION' }])).toBe(
            false,
        );
        expect(
            isStandard([
                {
                    type: 'BUTTONS',
                    buttons: [{ type: 'FLOW', text: 'Open' }],
                },
            ]),
        ).toBe(false);
    });
});

describe('template list', () => {
    const tpl = (
        id: string,
        name: string,
        status: string,
        category = 'MARKETING',
        rejected = 'NONE',
    ): Schemas['Template'] => ({
        id,
        account_id: ACC,
        name,
        language: 'tr',
        category,
        status,
        parameter_format: 'POSITIONAL',
        rejected_reason: rejected,
        components: [],
    });
    const list = [
        tpl('1', 'winter_sale', 'APPROVED'),
        tpl('2', 'order_ready', 'PENDING', 'UTILITY'),
        tpl('3', 'spam', 'REJECTED', 'MARKETING', 'INVALID_FORMAT'),
    ];

    it('tones and rejection reasons', () => {
        expect(statusTone('APPROVED')).toBe('success');
        expect(statusTone('PENDING')).toBe('warning');
        expect(statusTone('REJECTED')).toBe('danger');
        expect(rejectionOf(list[0]!)).toBeUndefined();
        expect(rejectionOf(list[2]!)).toBe('INVALID_FORMAT');
    });
});

describe('inbox: templates with a media header', () => {
    const template: Schemas['Template'] = {
        id: 't1',
        account_id: ACC,
        name: 'winter_sale',
        language: 'tr',
        category: 'MARKETING',
        parameter_format: 'POSITIONAL',
        rejected_reason: '',
        status: 'APPROVED',
        components: [
            { type: 'HEADER', format: 'IMAGE' },
            { type: 'BODY', text: 'Merhaba {{1}}' },
        ],
    };

    it('asks for the header file from the library', () => {
        const slots = slotsOf(template);
        expect(slots.mediaHeader).toBe(true);
        expect(slots.headerMediaKind).toBe('image');
        const v = emptyValues();
        v.body['1'] = 'Ayşe';
        expect(missingSlots(slots, v)).toEqual(['header.media']);
        v.headerMedia = { type: 'image', assetId: 'a1', name: 'sale.jpg' };
        expect(missingSlots(slots, v)).toEqual([]);
    });

    it('sends the library file as header_media, and by id in raw components', () => {
        const v = emptyValues();
        v.body['1'] = 'Ayşe';
        v.headerMedia = { type: 'image', assetId: 'a1', name: 'sale.jpg' };
        expect(templateParams(template, v)).toEqual({
            body: ['Ayşe'],
            header_media: { type: 'image', asset_id: 'a1' },
        });
        // POST /messages names the library file; the server sends it with
        // a Meta media id (never a public link to the original).
        expect(metaComponents(template, v)[0]).toEqual({
            type: 'header',
            parameters: [
                {
                    type: 'image',
                    image: { messora_asset_id: 'a1' },
                },
            ],
        });
    });

    it('documents carry their file name', () => {
        const doc = {
            ...template,
            components: [
                { type: 'HEADER', format: 'DOCUMENT' },
                { type: 'BODY', text: 'Fatura' },
            ],
        };
        const v = emptyValues();
        v.headerMedia = { type: 'document', assetId: 'a2', name: 'inv.pdf' };
        expect(templateParams(doc, v)).toEqual({
            header_media: {
                type: 'document',
                asset_id: 'a2',
                filename: 'inv.pdf',
            },
        });
    });

    it('location headers stay unsupported', () => {
        const loc = {
            ...template,
            components: [{ type: 'HEADER', format: 'LOCATION' }],
        };
        const slots = slotsOf(loc);
        expect(slots.mediaHeader).toBe(true);
        expect(slots.headerMediaKind).toBeUndefined();
    });
});

test('a variable goes to the cursor, apart from the words around it', () => {
    const d = { ...emptyDraft('a'), body: 'Hello and welcome' };
    const one = insertVariable(d, 5, 'name', 'Anna');
    expect(one.body).toBe('Hello {{1}} and welcome');
    expect(one.examples).toEqual({ 'b:1': 'Anna' });
    expect(insertVariable(one, undefined).body).toBe(
        'Hello {{1}} and welcome {{2}}',
    );
    const named = { ...d, format: 'NAMED' as const };
    expect(insertVariable(named, 5, 'order').body).toBe(
        'Hello {{order_no}} and welcome',
    );
});

test('numbered variables become named ones and back, with their examples', () => {
    const d = {
        ...emptyDraft('a'),
        body: 'Hi {{1}}, {{2}} off',
        examples: { 'b:1': 'Anna', 'b:2': '25%' },
    };
    const named = withFormat(d, 'NAMED');
    expect(named.body).toBe('Hi {{name}}, {{value_2}} off');
    expect(named.examples).toEqual({ 'b:name': 'Anna', 'b:value_2': '25%' });
    expect(withFormat(named, 'POSITIONAL')).toEqual(d);
});

test('advice on what Meta often rejects', () => {
    const body = (text: string) => adviceOf({ ...emptyDraft('a'), body: text });
    expect(body('{{1}} is ready for you')).toEqual(['edge']);
    expect(body('Hello {{1}} {{2}}, your order is on its way')).toEqual([
        'adjacent',
    ]);
    expect(body('Hi {{1}} ok')).toEqual(['many']);
    expect(body('See https://bit.ly/x for the details')).toEqual(['shortLink']);
    expect(body('Hello {{1}}, your order is ready.')).toEqual([]);
});

test('every problem belongs to the step where it can be fixed', () => {
    const t = ((k: string) => k) as never;
    const d = {
        ...emptyDraft(''),
        headerKind: 'TEXT' as const,
        header: 'Hi {{1}}',
        buttons: [
            { key: 1, type: 'URL' as const, text: '', value: '', example: '' },
        ],
    };
    const steps = Object.fromEntries(
        Object.keys(validateDraft(t, d)).map((k) => [k, stepOf(k)]),
    );
    expect(steps).toEqual({
        account_id: 'purpose',
        name: 'purpose',
        'example-h:1': 'frame',
        body: 'message',
        'button-0-text': 'buttons',
        'button-0-value': 'buttons',
    });
});
