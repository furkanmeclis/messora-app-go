import type { Schemas } from '@/api/client';
import {
    contactFields,
    prefill,
    stepValue,
    templateSteps,
    withStepValue,
} from '@/features/inbox/template-fields';
import {
    fieldErrors,
    HEADER_PARAM_MAX,
    metaComponents,
    templateParams,
    templatePreview,
    unsendable,
} from '@/features/inbox/template-params';
import {
    emptyValues,
    shapeOf,
    type ParamValues,
} from '@/features/templates/params';
import {
    messageView,
    withFile,
    withOwnFiles,
} from '@/features/templates/slots';

type Template = Schemas['Template'];
const NOW = Date.parse('2026-12-04T12:00:00Z');

const tpl = (components: object[], patch: Partial<Template> = {}) =>
    ({
        id: 't1',
        account_id: 'a1',
        name: 'order_shipped',
        language: 'tr',
        category: 'UTILITY',
        parameter_format: 'POSITIONAL',
        rejected_reason: '',
        status: 'APPROVED',
        components,
        ...patch,
    }) as Template;
const body = (text: string) => ({ type: 'BODY', text });
const buttons = (...list: object[]) => ({ type: 'BUTTONS', buttons: list });
const link = (url = 'https://x.co/t/{{1}}') => ({
    type: 'URL',
    text: 'Takip',
    url,
});
const reply = { type: 'QUICK_REPLY', text: 'Tamam' };
const phone = { type: 'PHONE_NUMBER', text: 'Ara', phone_number: '+9053' };

const keys = (t: Template) => templateSteps(t).map((s) => s.key);
/** Fills the text steps as the person would, one after the other. */
const fill = (t: Template, texts: Record<string, string>, v = emptyValues()) =>
    templateSteps(t).reduce(
        (out, s) =>
            texts[s.key] === undefined
                ? out
                : withStepValue(s, out, texts[s.key]!),
        v,
    );
const raw = (t: Template, v: ParamValues) =>
    metaComponents(templateParams(t, v), shapeOf(t));
const text = (value: string) => ({ type: 'text', text: value });

describe('the customer’s own data', () => {
    const contact = {
        name: 'Ayşe Yılmaz',
        phone: '+905321234567',
        email: 'ayse@example.com',
        var1: 'Gold',
        attributes: { city: 'İstanbul', note: 'iki\nsatır' },
    };
    const fields = contactFields(contact);

    test('only fields with a value, cleaned for Meta', () => {
        expect(fields.map((f) => [f.key, f.value])).toEqual([
            ['first_name', 'Ayşe'],
            ['name', 'Ayşe Yılmaz'],
            ['phone', '+905321234567'],
            ['email', 'ayse@example.com'],
            ['var1', 'Gold'],
            ['city', 'İstanbul'],
            ['note', 'iki satır'],
        ]);
        // A number is not a name.
        expect(
            contactFields({
                name: '+90 532 123 45 67',
                phone: '+905321234567',
            }).map((f) => f.key),
        ).toEqual(['phone']);
        expect(contactFields(null)).toEqual([]);
    });

    test('greetings and named values fill themselves, the rest does not', () => {
        const filled = (s: string, patch?: Partial<Template>) =>
            prefill(tpl([body(s)], patch), fields).body;
        expect(filled('Merhaba {{1}}, {{2}} kargoda.')).toEqual({
            '1': 'Ayşe',
        });
        expect(filled('Sayın *{{1}}*, hoş geldiniz.')).toEqual({
            '1': 'Ayşe Yılmaz',
        });
        expect(filled('Sipariş {{1}} hazır.')).toEqual({});
        expect(
            filled('{{first_name}} {{city}} {{order}}', {
                parameter_format: 'NAMED',
            }),
        ).toEqual({ first_name: 'Ayşe', city: 'İstanbul' });
    });

    test('a carousel card greets too, a code or a link never fills itself', () => {
        const cards = [
            { components: [{ type: 'HEADER', format: 'IMAGE' }, body('Yeni')] },
            {
                components: [
                    { type: 'HEADER', format: 'IMAGE' },
                    body('Merhaba {{1}}'),
                    buttons(link()),
                ],
            },
        ];
        const v = prefill(
            tpl([body('x'), { type: 'CAROUSEL', cards }]),
            fields,
        );
        expect(v.cards[1]).toEqual({ body: { '1': 'Ayşe' }, buttons: {} });
        const otp = tpl([body('{{1}} kodunuz'), buttons(link())], {
            category: 'AUTHENTICATION',
        });
        expect(prefill(otp, fields)).toEqual(emptyValues());
    });
});

describe('text, links and files', () => {
    const order = tpl([
        { type: 'HEADER', format: 'TEXT', text: 'Order {{1}}' },
        body('Hi {{1}},\nyour parcel arrives {{2}} at noon.'),
        buttons(link()),
    ]);

    test('one step per value, in reading order, with the words around it', () => {
        expect(keys(order)).toEqual([
            'header:1',
            'body:1',
            'body:2',
            'button:0',
        ]);
        const steps = templateSteps(order);
        expect(steps[2]!.context).toBe('your parcel arrives {{2}} at noon.');
        expect(Object.keys(fieldErrors(order, emptyValues(), NOW))).toEqual(
            keys(order),
        );
        const v = fill(order, {
            'header:1': ' 42 ',
            'body:1': 'Ayşe',
            'body:2': 'tomorrow',
            'button:0': 'TR42 ',
        });
        expect(steps.map((s) => stepValue(s, v))).toEqual([
            ' 42 ',
            'Ayşe',
            'tomorrow',
            'TR42 ',
        ]);
        expect(fieldErrors(order, v, NOW)).toEqual({});
        // Without the spaces around what was typed.
        expect(templateParams(order, v)).toEqual({
            header: ['42'],
            body: ['Ayşe', 'tomorrow'],
            buttons: ['TR42'],
        });
        expect(raw(order, v)).toEqual([
            { type: 'header', parameters: [text('42')] },
            { type: 'body', parameters: [text('Ayşe'), text('tomorrow')] },
            {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [text('TR42')],
            },
        ]);
        expect(templatePreview(order, v)).toBe(
            'Hi Ayşe,\nyour parcel arrives tomorrow at noon.',
        );
    });

    test('Meta’s rules for each value', () => {
        expect(
            fieldErrors(
                order,
                fill(order, {
                    'header:1': 'x'.repeat(HEADER_PARAM_MAX + 1),
                    'body:1': 'İki\nsatır',
                    'body:2': 'çok     boşluk',
                    'button:0': 'TR 42',
                }),
                NOW,
            ),
        ).toEqual({
            'header:1': 'tooLong',
            'body:1': 'newline',
            'body:2': 'spaces',
            'button:0': 'url',
        });
    });

    test('named values keep their names', () => {
        const t = tpl([body('Hi {{name}}')], { parameter_format: 'NAMED' });
        const v = fill(t, { 'body:name': 'Ayşe' });
        expect(templateParams(t, v)).toEqual({ body: { name: 'Ayşe' } });
        expect(raw(t, v)).toEqual([
            {
                type: 'body',
                parameters: [
                    { type: 'text', parameter_name: 'name', text: 'Ayşe' },
                ],
            },
        ]);
    });

    test('a link’s value goes to its own button, whatever is before it', () => {
        const sent = (list: object[], texts: Record<string, string>) => {
            const t = tpl([body('Merhaba'), buttons(...list)]);
            const v = fill(t, texts);
            expect(fieldErrors(t, v, NOW)).toEqual({});
            return [
                templateParams(t, v).buttons,
                raw(t, v).map((c) => c.index),
            ];
        };
        expect(sent([reply, link()], { 'button:1': 'TR42' })).toEqual([
            ['', 'TR42'],
            ['1'],
        ]);
        expect(
            sent([phone, link(), reply, link()], {
                'button:1': 'a',
                'button:3': 'b',
            }),
        ).toEqual([
            ['', 'a', '', 'b'],
            ['1', '3'],
        ]);
        expect(sent([link('https://x.co'), phone], {})).toEqual([
            undefined,
            [],
        ]);
    });

    test('a header’s file comes from the library, by its id', () => {
        const t = tpl([{ type: 'HEADER', format: 'DOCUMENT' }, body('Fatura')]);
        expect(templateSteps(t)[0]).toMatchObject({
            key: 'media',
            file: 'document',
        });
        expect(fieldErrors(t, emptyValues(), NOW)).toEqual({
            media: 'required',
        });
        const v = withFile(
            emptyValues(),
            { kind: 'document' },
            { id: 'a2', name: 'inv.pdf' },
        );
        expect(fieldErrors(t, v, NOW)).toEqual({});
        expect(stepValue(templateSteps(t)[0]!, v)).toBe('inv.pdf');
        expect(templateParams(t, v)).toEqual({
            header_media: {
                type: 'document',
                asset_id: 'a2',
                filename: 'inv.pdf',
            },
        });
        expect(raw(t, v)).toEqual([
            {
                type: 'header',
                parameters: [
                    {
                        type: 'document',
                        document: {
                            messora_asset_id: 'a2',
                            filename: 'inv.pdf',
                        },
                    },
                ],
            },
        ]);
    });

    test('a place needs real coordinates', () => {
        const t = tpl([
            { type: 'HEADER', format: 'LOCATION' },
            body('Buradayız'),
        ]);
        expect(keys(t)).toEqual(['location']);
        const at = (latitude: string, longitude: string): ParamValues => ({
            ...emptyValues(),
            location: { latitude, longitude, name: 'Mağaza', address: '' },
        });
        expect(fieldErrors(t, at('', ''), NOW)).toEqual({
            location: 'required',
        });
        expect(fieldErrors(t, at('141', '28.9'), NOW)).toEqual({
            location: 'coordinates',
        });
        const v = at('41.0082', '28.9784');
        expect(fieldErrors(t, v, NOW)).toEqual({});
        expect(raw(t, v)).toEqual([
            {
                type: 'header',
                parameters: [
                    {
                        type: 'location',
                        location: {
                            latitude: '41.0082',
                            longitude: '28.9784',
                            name: 'Mağaza',
                        },
                    },
                ],
            },
        ]);
    });
});

describe('codes and offers', () => {
    const coupon = { type: 'COPY_CODE', example: 'SAVE10' };

    test('a copy code button gets its code', () => {
        const t = tpl([body('İndirim'), buttons(reply, coupon)]);
        expect(keys(t)).toEqual(['coupon']);
        expect(fieldErrors(t, emptyValues(), NOW)).toEqual({
            coupon: 'required',
        });
        expect(
            fieldErrors(t, fill(t, { coupon: 'X'.repeat(21) }), NOW),
        ).toEqual({ coupon: 'tooLong' });
        const v = fill(t, { coupon: 'KIS20' });
        expect(fieldErrors(t, v, NOW)).toEqual({});
        expect(templateParams(t, v)).toEqual({ coupon_code: 'KIS20' });
        expect(raw(t, v)).toEqual([
            {
                type: 'button',
                sub_type: 'copy_code',
                index: '1',
                parameters: [{ type: 'coupon_code', coupon_code: 'KIS20' }],
            },
        ]);
    });

    test('a limited-time offer needs an end in the future and a short code', () => {
        const t = tpl(
            [
                {
                    type: 'LIMITED_TIME_OFFER',
                    limited_time_offer: {
                        text: 'Son gün',
                        has_expiration: true,
                    },
                },
                body('Merhaba {{1}}'),
                buttons(coupon, link()),
            ],
            { category: 'MARKETING' },
        );
        expect(keys(t)).toEqual(['body:1', 'button:1', 'expiration', 'coupon']);
        const v = fill(t, {
            'body:1': 'Ayşe',
            'button:1': 'kis',
            coupon: 'X'.repeat(16),
        });
        expect(fieldErrors(t, v, NOW)).toEqual({
            expiration: 'required',
            coupon: 'tooLong',
        });
        expect(
            fieldErrors(t, { ...v, coupon: 'KIS', expirationMs: NOW }, NOW),
        ).toEqual({ expiration: 'past' });
        const ok = { ...v, coupon: 'KIS', expirationMs: NOW + 3600_000 };
        expect(fieldErrors(t, ok, NOW)).toEqual({});
        expect(templateParams(t, ok)).toEqual({
            body: ['Ayşe'],
            buttons: ['', 'kis'],
            coupon_code: 'KIS',
            expiration_time_ms: NOW + 3600_000,
        });
        // As Meta orders them: the offer, then the buttons by position.
        expect(raw(t, ok).map((c) => [c.type, c.sub_type, c.index])).toEqual([
            ['body', undefined, undefined],
            ['limited_time_offer', undefined, undefined],
            ['button', 'copy_code', '0'],
            ['button', 'url', '1'],
        ]);
    });

    test('an authentication template takes one code, for text and button', () => {
        const t = tpl(
            [
                body('*{{1}}* doğrulama kodunuz.'),
                // Meta stores the one-time code's button as a link.
                buttons(link('https://www.whatsapp.com/otp/?code=otp{{1}}')),
            ],
            { category: 'AUTHENTICATION' },
        );
        expect(keys(t)).toEqual(['otp']);
        expect(fieldErrors(t, emptyValues(), NOW)).toEqual({ otp: 'required' });
        expect(fieldErrors(t, fill(t, { otp: '1'.repeat(16) }), NOW)).toEqual({
            otp: 'tooLong',
        });
        const v = fill(t, { otp: '123456' });
        expect(templateParams(t, v)).toEqual({ otp_code: '123456' });
        expect(raw(t, v)).toEqual([
            { type: 'body', parameters: [text('123456')] },
            {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [text('123456')],
            },
        ]);
        expect(templatePreview(t, v)).toBe('*123456* doğrulama kodunuz.');
    });

    test('a form button is sent without questions', () => {
        const t = tpl([body('Randevu'), buttons({ type: 'FLOW', text: 'Aç' })]);
        expect(keys(t)).toEqual([]);
        expect(unsendable(t)).toBeNull();
        expect(templateParams(t, emptyValues())).toEqual({});
        expect(raw(t, emptyValues())).toEqual([
            {
                type: 'button',
                sub_type: 'flow',
                index: '0',
                parameters: [
                    { type: 'action', action: { flow_token: 'unused' } },
                ],
            },
        ]);
    });
});

describe('carousels', () => {
    const card = (format: string) => ({
        components: [
            { type: 'HEADER', format },
            body('{{1}} TL'),
            buttons(reply, link()),
        ],
    });
    const t = tpl([
        body('Merhaba {{1}}'),
        { type: 'CAROUSEL', cards: [card('IMAGE'), card('VIDEO')] },
    ]);

    test('every card asks for its own file and values', () => {
        expect(keys(t)).toEqual([
            'body:1',
            'card:0:media',
            'card:0:body:1',
            'card:0:button:1',
            'card:1:media',
            'card:1:body:1',
            'card:1:button:1',
        ]);
        expect(Object.keys(fieldErrors(t, emptyValues(), NOW))).toEqual(
            keys(t),
        );
        // The last card first: the first one is still open.
        const half = withFile(
            fill(t, { 'card:1:body:1': '20' }),
            { kind: 'video', card: 1 },
            { id: 'v', name: 'v.mp4' },
        );
        expect(Object.keys(fieldErrors(t, half, NOW))).toEqual([
            'body:1',
            'card:0:media',
            'card:0:body:1',
            'card:0:button:1',
            'card:1:button:1',
        ]);
    });

    test('a card’s values and links go to their own place', () => {
        let v = fill(t, {
            'body:1': 'Ayşe',
            'card:0:body:1': '10',
            'card:0:button:1': 'canta',
            'card:1:body:1': '20',
            'card:1:button:1': 'saat',
        });
        v = withFile(v, { kind: 'image', card: 0 }, { id: 'i', name: 'i.png' });
        v = withFile(v, { kind: 'video', card: 1 }, { id: 'v', name: 'v.mp4' });
        expect(fieldErrors(t, v, NOW)).toEqual({});
        expect(templateParams(t, v)).toEqual({
            body: ['Ayşe'],
            cards: [
                {
                    header_media: { type: 'image', asset_id: 'i' },
                    body: ['10'],
                    buttons: ['', 'canta'],
                },
                {
                    header_media: { type: 'video', asset_id: 'v' },
                    body: ['20'],
                    buttons: ['', 'saat'],
                },
            ],
        });
        const [, carousel] = raw(t, v);
        expect(carousel).toMatchObject({ type: 'carousel' });
        expect((carousel!.cards as object[])[1]).toEqual({
            card_index: 1,
            components: [
                {
                    type: 'header',
                    parameters: [
                        { type: 'video', video: { messora_asset_id: 'v' } },
                    ],
                },
                { type: 'body', parameters: [text('20')] },
                {
                    type: 'button',
                    sub_type: 'url',
                    index: '1',
                    parameters: [text('saat')],
                },
            ],
        });
        const view = messageView(t, v, undefined, (id) => `lib/${id}`);
        expect(view.cards).toEqual([{ '1': '10' }, { '1': '20' }]);
        expect(view.cardMedia).toEqual(['lib/i', 'lib/v']);
    });
});

test('the template’s own library files are chosen already', () => {
    const own = (kind: string, card?: number) => ({
        asset_id: `asset-${kind}`,
        kind,
        name: `own.${kind}`,
        ...(card === undefined ? {} : { card }),
    });
    const of = (components: object[], files?: object[]) =>
        tpl(components, { files } as Partial<Template>);
    const image = { type: 'HEADER', format: 'IMAGE' };
    const one = of([image, body('Hi')], [own('image')]);
    const v = prefill(one, []);
    expect(fieldErrors(one, v, NOW)).toEqual({});
    expect(stepValue(templateSteps(one)[0]!, v)).toBe('own.image');
    expect(templateParams(one, v).header_media).toEqual({
        type: 'image',
        asset_id: 'asset-image',
    });
    // Another file takes its place.
    const other = withFile(v, { kind: 'image' }, { id: 'n', name: 'n.png' });
    expect(templateParams(one, other).header_media?.asset_id).toBe('n');

    const card = (format: string) => ({
        components: [{ type: 'HEADER', format }, body('x')],
    });
    const cards = of(
        [
            body('Hi'),
            { type: 'CAROUSEL', cards: [card('IMAGE'), card('VIDEO')] },
        ],
        // The first card's file does not fit the card any more.
        [own('video', 0), own('video', 1), own('video', 7)],
    );
    expect(Object.keys(fieldErrors(cards, prefill(cards, []), NOW))).toEqual([
        'card:0:media',
    ]);

    // An older server, or a file deleted from the library: asked as before.
    for (const files of [undefined, []])
        expect(
            withOwnFiles(of([image, body('Hi')], files), emptyValues()),
        ).toEqual(emptyValues());
});

test('what nobody can fill in is not sent', () => {
    const product = {
        components: [{ type: 'HEADER', format: 'PRODUCT' }, buttons(reply)],
    };
    for (const type of ['CATALOG', 'MPM', 'SPM'])
        expect(
            unsendable(tpl([body('x'), buttons({ type, text: 'Bak' })])),
        ).toBe('products');
    expect(
        unsendable(tpl([body('x'), { type: 'CAROUSEL', cards: [product] }])),
    ).toBe('products');
    expect(
        unsendable(tpl([{ type: 'HEADER', format: 'HOLOGRAM' }, body('x')])),
    ).toBe('header');
    for (const format of ['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'])
        expect(
            unsendable(tpl([{ type: 'HEADER', format }, body('x')])),
        ).toBeNull();
});
