import type { Schemas } from '@/api/client';
import {
    emptyValues,
    metaComponents,
    missingSlots,
    templateParams,
} from '@/features/inbox/template-params';
import { slotsOf } from '@/features/inbox/templates';
import {
    buildComponents,
    canAddButton,
    createRequest,
    draftFromSaved,
    emptyDraft,
    filterTemplates,
    isStandard,
    nextVariable,
    rejectionOf,
    sampleValues,
    statusTone,
    validateDraft,
    type Draft,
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

    it('filters by search, status and category', () => {
        expect(filterTemplates(list, { q: 'ORDER' }).map((x) => x.id)).toEqual([
            '2',
        ]);
        expect(
            filterTemplates(list, { q: '', status: 'REJECTED' }).map(
                (x) => x.id,
            ),
        ).toEqual(['3']);
        expect(
            filterTemplates(list, { q: '', category: 'MARKETING' }).length,
        ).toBe(2);
    });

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

    it('sends the library file as header_media, and a link as raw components', () => {
        const v = emptyValues();
        v.body['1'] = 'Ayşe';
        v.headerMedia = { type: 'image', assetId: 'a1', name: 'sale.jpg' };
        expect(templateParams(template, v)).toEqual({
            body: ['Ayşe'],
            header_media: { type: 'image', asset_id: 'a1' },
        });
        // Without a link the raw components have no header.
        expect(metaComponents(template, v)[0]).toMatchObject({ type: 'body' });
        v.headerMedia.link = 'https://acme.messora.tech/l/x';
        expect(metaComponents(template, v)[0]).toEqual({
            type: 'header',
            parameters: [
                {
                    type: 'image',
                    image: { link: 'https://acme.messora.tech/l/x' },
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
