import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    buildComponents,
    copyName,
    nameTaken,
    sameTemplate,
    variableAdvice,
    variableProblem,
    draftForCopy,
    draftForEdit,
    draftFromSaved,
    emptyCard,
    emptyDraft,
    followTemplate,
    nextVariable,
    templateName,
    validateDraft,
    type Draft,
} from './draft.ts';
import { locales } from '../../../../i18n/config.ts';
import { INDUSTRIES, sectorGuide } from '../../../../lib/sector-guide.ts';

// Messages are not needed: keys stand in for them.
const t = ((key: string) => key) as unknown as Parameters<
    typeof validateDraft
>[0];

function draft(patch: Partial<Draft>): Draft {
    return { ...emptyDraft('acc'), name: 'x', ...patch };
}

test('limited-time offer: Meta documented shape', () => {
    const d = draft({
        kind: 'lto',
        headerKind: 'IMAGE',
        headerHandle: '4::aW...',
        ltoText: 'Expiring offer!',
        ltoExpiration: true,
        body: 'Good news, {{1}}! Use code {{2}}.',
        examples: { 'b:1': 'Pablo', 'b:2': 'CARIBE25' },
        ltoCoupon: 'CARIBE25',
        ltoUrl: {
            text: 'Book now!',
            value: 'https://a.test/offers?code={{1}}',
            example: 'https://a.test/offers?ref=n3mtql',
        },
    });
    assert.deepEqual(validateDraft(t, d), {});
    assert.deepEqual(buildComponents(d), [
        {
            type: 'HEADER',
            format: 'IMAGE',
            example: { header_handle: ['4::aW...'] },
        },
        {
            type: 'LIMITED_TIME_OFFER',
            limited_time_offer: {
                text: 'Expiring offer!',
                has_expiration: true,
            },
        },
        {
            type: 'BODY',
            text: 'Good news, {{1}}! Use code {{2}}.',
            example: { body_text: [['Pablo', 'CARIBE25']] },
        },
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'COPY_CODE', example: 'CARIBE25' },
                {
                    type: 'URL',
                    text: 'Book now!',
                    url: 'https://a.test/offers?code={{1}}',
                    example: ['https://a.test/offers?ref=n3mtql'],
                },
            ],
        },
    ]);
    // Meta's limits: offer text 16, coupon 15, body 600.
    const bad = validateDraft(t, {
        ...d,
        ltoText: 'x'.repeat(17),
        ltoCoupon: 'x'.repeat(16),
        body: 'x'.repeat(601),
    });
    assert.ok(bad['lto-text'] && bad['lto-coupon'] && bad.body);
});

test('carousel cards share one structure', () => {
    const card = (k: number, handle: string, slug: string) => ({
        ...emptyCard(k, ['QUICK_REPLY', 'URL']),
        handle,
        buttons: [
            { text: 'More', value: '', example: '' },
            {
                text: 'Shop',
                value: 'https://s.test/{{1}}',
                example: slug,
            },
        ],
    });
    const d = draft({
        kind: 'carousel',
        body: 'Rare succulents, {{1}}!',
        examples: { 'b:1': 'Pablo' },
        cardButtons: ['QUICK_REPLY', 'URL'],
        cards: [card(1, 'h1', 'BLUE'), card(2, 'h2', 'RED')],
    });
    assert.deepEqual(validateDraft(t, d), {});
    const comps = buildComponents(d);
    assert.equal(comps.length, 2);
    const carousel = comps[1] as {
        type: string;
        cards: { components: { type: string }[] }[];
    };
    assert.equal(carousel.type, 'CAROUSEL');
    assert.equal(carousel.cards.length, 2);
    assert.deepEqual(
        carousel.cards[1]!.components.map((c) => c.type),
        ['HEADER', 'BUTTONS'],
    );
    // One card or a missing sample is refused.
    const one = validateDraft(t, { ...d, cards: [d.cards[0]!] });
    assert.ok(one.cards);
    const noSample = validateDraft(t, {
        ...d,
        cards: [d.cards[0]!, { ...d.cards[1]!, handle: '' }],
    });
    assert.ok(noSample['card-1-media']);
});

test('authentication: OTP button variants', () => {
    const d = draft({
        kind: 'authentication',
        category: 'AUTHENTICATION',
        auth: {
            otpType: 'ONE_TAP',
            security: true,
            expiry: '5',
            text: 'Copy',
            autofill: 'Autofill',
            packageName: 'com.example.app',
            signatureHash: 'K8a/AINcGX7',
            zeroTapTerms: false,
        },
    });
    assert.deepEqual(validateDraft(t, d), {});
    assert.deepEqual(buildComponents(d), [
        { type: 'BODY', add_security_recommendation: true },
        { type: 'FOOTER', code_expiration_minutes: 5 },
        {
            type: 'BUTTONS',
            buttons: [
                {
                    type: 'OTP',
                    otp_type: 'ONE_TAP',
                    text: 'Copy',
                    autofill_text: 'Autofill',
                    supported_apps: [
                        {
                            package_name: 'com.example.app',
                            signature_hash: 'K8a/AINcGX7',
                        },
                    ],
                },
            ],
        },
    ]);
    const zero = validateDraft(t, {
        ...d,
        auth: { ...d.auth, otpType: 'ZERO_TAP', signatureHash: 'short' },
    });
    assert.ok(zero['otp-terms'] && zero['otp-hash']);
    assert.ok(
        validateDraft(t, { ...d, auth: { ...d.auth, expiry: '91' } })[
            'otp-expiry'
        ],
    );
});

test('standard buttons: limits and grouping', () => {
    const b = (type: Draft['buttons'][0]['type'], value = '') => ({
        key: Math.random(),
        type,
        text: 'Go',
        value,
        example: '',
        flowAction: 'navigate' as const,
    });
    const ok = draft({
        body: 'Hi',
        buttons: [
            b('QUICK_REPLY'),
            b('QUICK_REPLY'),
            b('URL', 'https://a.test/'),
            b('COPY_CODE', 'SAVE10'),
            b('FLOW', '1234'),
        ],
    });
    assert.deepEqual(validateDraft(t, ok), {});
    const flow = (buildComponents(ok)[1] as { buttons: unknown[] }).buttons[4];
    assert.deepEqual(flow, {
        type: 'FLOW',
        text: 'Go',
        flow_id: '1234',
        flow_action: 'navigate',
    });
    const split = draft({
        body: 'Hi',
        buttons: [
            b('QUICK_REPLY'),
            b('URL', 'https://a.test/'),
            b('QUICK_REPLY'),
        ],
    });
    assert.ok(validateDraft(t, split).buttons);
    const url = draft({
        body: 'Hi',
        buttons: [b('URL', 'https://a.test/{{1}}/x')],
    });
    assert.ok(validateDraft(t, url)['button-0-value']);
});

test('next variable', () => {
    assert.equal(nextVariable('Hi {{1}} {{2}}', false), '3');
    assert.equal(nextVariable('', false), '1');
    assert.equal(nextVariable('Hi {{value}}', true), 'value_2');
    assert.equal(nextVariable('', true, 'customer_name'), 'customer_name');
    assert.equal(nextVariable('{{date}}', true, 'date'), 'date_2');
    assert.equal(nextVariable('{{1}}', false, 'date'), '2');
});

test('a sector guide draft opens in the builder and round-trips', () => {
    const d = draftFromSaved('acc', {
        name: 'randevu_hatirlatma',
        language: 'tr',
        category: 'UTILITY',
        components: [
            {
                type: 'BODY',
                text: 'Merhaba {{1}}, randevunuz: {{2}}. Görüşmek üzere!',
                example: { body_text: [['Ayşe', '25 Mart']] },
            },
            {
                type: 'BUTTONS',
                buttons: [{ type: 'QUICK_REPLY', text: 'Geliyorum' }],
            },
        ],
    });
    assert.equal(d.category, 'UTILITY');
    assert.equal(d.examples['b:2'], '25 Mart');
    assert.equal(d.buttons[0]?.text, 'Geliyorum');
    assert.deepEqual(validateDraft(t, d), {});
    const comps = buildComponents(d);
    assert.ok(comps.some((c) => c.type === 'BUTTONS'));
});

test('a new template starts from the workspace defaults', () => {
    const plain = emptyDraft('acc');
    assert.equal(plain.language, 'tr');
    assert.equal(plain.category, 'MARKETING');
    assert.equal(plain.footer, '');
    const d = emptyDraft('acc', {
        language: 'en_US',
        category: 'UTILITY',
        footer: 'Reply STOP to opt out',
    });
    assert.equal(d.language, 'en_US');
    assert.equal(d.category, 'UTILITY');
    assert.equal(d.footer, 'Reply STOP to opt out');
    assert.deepEqual(buildComponents({ ...d, name: 'x', body: 'Hi' }).at(-1), {
        type: 'FOOTER',
        text: 'Reply STOP to opt out',
    });
    // A saved draft keeps its own language, category and footer.
    const saved = draftFromSaved(
        'acc',
        {
            name: 'welcome',
            language: 'tr',
            category: 'MARKETING',
            components: [
                { type: 'BODY', text: 'Merhaba' },
                { type: 'FOOTER', text: 'Kendi altbilgisi' },
            ],
        },
        { language: 'de', category: 'UTILITY', footer: 'Default' },
    );
    assert.equal(saved.language, 'tr');
    assert.equal(saved.category, 'MARKETING');
    assert.equal(saved.footer, 'Kendi altbilgisi');
});

test('a typed name turns into the letters Meta takes', () => {
    assert.equal(templateName('Sipariş Güncelleme'), 'siparis_guncelleme');
    assert.equal(templateName('IŞIK-ığdır İÇİN'), 'isik_igdir_icin');
    assert.equal(templateName('Größe & Crème ø!'), 'grosse_creme_o');
    assert.equal(templateName('sale_2'), 'sale_2');
});

test('a copy gets the next name', () => {
    assert.equal(copyName('sale'), 'sale_2');
    assert.equal(copyName('sale_2'), 'sale_3');
    assert.equal(copyName('sale_2026'), 'sale_2026_2');
    assert.equal(copyName('sale', ['sale', 'sale_2', 'sale_3']), 'sale_4');
    assert.equal(copyName('sale_2', ['sale_3']), 'sale_4');
    const long = copyName('a'.repeat(512));
    assert.equal(long.length, 512);
    assert.ok(long.endsWith('_2'));
});

test('a name is taken per account and language', () => {
    const d = draft({ name: 'sale', language: 'tr' });
    const x = { account_id: 'acc', name: 'sale', language: 'tr' };
    assert.ok(nameTaken(d, [x]));
    assert.ok(!nameTaken(d, [{ ...x, language: 'en' }]));
    assert.ok(!nameTaken(d, [{ ...x, account_id: 'other' }]));
});

test('Meta takes the texts of every sector guide', () => {
    for (const locale of locales)
        for (const industry of INDUSTRIES)
            for (const x of sectorGuide(industry, locale).templates)
                assert.equal(
                    variableAdvice(t, x.body, false),
                    null,
                    `${industry}/${x.key}/${locale}: ${x.body}`,
                );
});

test('a copy with only another name is the same template', () => {
    const d = draft({ body: 'Hello {{1}}, thanks!', examples: { 'b:1': 'A' } });
    assert.ok(sameTemplate(d, { ...d, name: 'other', body: `${d.body} ` }));
    assert.ok(!sameTemplate(d, { ...d, body: 'Dear {{1}}, thank you!' }));
    assert.ok(!sameTemplate(d, { ...d, category: 'UTILITY' }));
    assert.ok(!sameTemplate(d, { ...d, language: 'xx' }));
});

test('what Meta refuses about the variables of a text', () => {
    const p = (body: string, named = false) =>
        variableAdvice(t, body, named)?.replace('templates.validation.', '');
    assert.equal(p('Plain text'), undefined);
    assert.equal(p('Hello {{1}}, your order {{2}} is on its way.'), undefined);
    assert.match(p('{{1}}, your order is on its way.')!, /^variableStart/);
    assert.match(p(' Your order is on its way, {{1}} ')!, /^variableEnd/);
    assert.match(
        p('Dear {{first_name}} {{last_name}}, thank you!', true)!,
        /^variablesTogether/,
    );
    // Two in a row are advised against, not refused.
    assert.equal(
        variableProblem(t, 'Dear {{1}} {{2}}, thank you!', false),
        null,
    );
    assert.match(p('Hi {{1}}!')!, /^tooManyVariables/);
    assert.match(p('Hello {{2}}, your order is here.')!, /^positionalOrder/);
});

/** The draft's components after a trip through a saved template. */
function reopened(d: Draft) {
    const saved = draftFromSaved('acc', {
        name: d.name,
        language: d.language,
        category: d.category,
        parameter_format: d.format,
        components: buildComponents(d),
    });
    return { saved, components: buildComponents(saved) };
}

test('an existing template opens with all of its parts', () => {
    const standard = draft({
        format: 'NAMED',
        headerKind: 'TEXT',
        header: 'Hi {{name}}',
        body: 'Order {{no}}',
        footer: 'Shop',
        examples: { 'h:name': 'Anna', 'b:no': '42' },
        buttons: (
            [
                ['URL', 'Track', 'https://x.test/{{1}}', 'https://x.test/42'],
                ['PHONE_NUMBER', 'Call', '+905551112233', ''],
                ['COPY_CODE', '', 'SAVE10', ''],
                ['FLOW', 'Open', '123', ''],
            ] as const
        ).map(([type, text, value, example], key) => ({
            key,
            type,
            text,
            value,
            example,
            flowAction: 'data_exchange',
        })),
    });
    assert.deepEqual(reopened(standard).components, buildComponents(standard));

    const lto = draft({
        kind: 'lto',
        ltoText: 'Hurry',
        ltoExpiration: false,
        ltoCoupon: 'XMAS',
        ltoUrl: { text: 'Shop', value: 'https://x.test', example: '' },
        body: 'Hello',
    });
    assert.deepEqual(reopened(lto).components, buildComponents(lto));

    const card = {
        ...emptyCard(1, ['URL']),
        body: 'Shoe {{1}}',
        examples: { '1': 'A' },
        buttons: [{ text: 'Buy', value: 'https://x.test', example: '' }],
    };
    const carousel = draft({
        kind: 'carousel',
        body: 'Look',
        cardHeader: 'VIDEO',
        cardBody: true,
        cards: [card, { ...card, key: 2 }],
    });
    assert.deepEqual(reopened(carousel).components, buildComponents(carousel));

    const otp = draft({ kind: 'authentication', category: 'AUTHENTICATION' });
    assert.deepEqual(reopened(otp).components, buildComponents(otp));
});

test('sample files of an existing template are chosen again', () => {
    const { saved } = reopened(
        draft({ headerKind: 'IMAGE', headerHandle: '4::x', body: 'Hi' }),
    );
    assert.equal(saved.headerKind, 'IMAGE');
    assert.equal(saved.headerHandle, '');
    assert.ok(validateDraft(t, saved).header);
});

test('an edit starts from the template as it is, media examples included', () => {
    const media = 'https://cdn.example.com/a.jpg';
    const header = (url: string) => ({
        type: 'HEADER',
        format: 'IMAGE',
        example: { header_handle: [url] },
    });
    const base = {
        account_id: 'a',
        name: 'spring',
        language: 'tr',
        category: 'MARKETING',
        parameter_format: 'POSITIONAL',
    };
    const components = [
        header(media),
        {
            type: 'BODY',
            text: 'Merhaba {{1}}, hoş geldiniz.',
            example: { body_text: [['Ali']] },
        },
        { type: 'FOOTER', text: 'Örnek' },
    ];
    const d = draftForEdit({ ...base, components }, 'current');
    assert.equal(d.name, 'spring');
    assert.equal(d.headerFile, 'current');
    assert.deepEqual(buildComponents(d), components);

    const carousel = [
        { type: 'BODY', text: 'New' },
        {
            type: 'CAROUSEL',
            cards: ['1', '2'].map((n) => ({
                components: [header(media + n), { type: 'BODY', text: n }],
            })),
        },
    ];
    assert.deepEqual(
        buildComponents(draftForEdit({ ...base, components: carousel }, 'x')),
        carousel,
    );
});

test('a template read again keeps what was typed and takes what Meta changed', () => {
    const was = draft({
        category: 'UTILITY',
        headerKind: 'IMAGE',
        headerHandle: 'https://cdn.example.com/a.jpg?old',
        body: 'Old',
        cards: [{ ...emptyCard(1, []), handle: 'https://cdn.example.com/1' }],
    });
    const now: Draft = {
        ...was,
        category: 'MARKETING',
        headerHandle: 'https://cdn.example.com/a.jpg?new',
        cards: [{ ...was.cards[0]!, handle: 'https://cdn.example.com/2' }],
    };
    const typed: Draft = { ...was, body: 'New text', footer: 'New' };
    const next = followTemplate(typed, was, now, true);
    assert.equal(
        next.body + next.footer + next.category,
        'New textNewMARKETING',
    );
    assert.equal(next.headerHandle, now.headerHandle);
    assert.equal(next.cards[0]!.handle, now.cards[0]!.handle);

    // What the member chose stays, unless it cannot be chosen any more.
    const chose: Draft = {
        ...was,
        category: 'MARKETING',
        headerHandle: '4::mine',
        cards: [{ ...was.cards[0]!, handle: '4::card' }],
    };
    const back: Draft = { ...was, headerHandle: 'https://x.test/b' };
    const same = followTemplate(chose, was, back, false);
    assert.equal(same.category, 'MARKETING');
    assert.equal(same.headerHandle, '4::mine');
    assert.equal(same.cards[0]!.handle, '4::card');
    assert.equal(followTemplate(chose, was, back, true).category, 'UTILITY');
});

test('a refused edit becomes a new template with the same content', () => {
    const edited = draft({
        name: 'spring',
        headerKind: 'IMAGE',
        headerHandle: '4::mine',
        headerFile: 'mine.jpg',
        headerPreview: 'blob:x',
        body: 'New text',
        buttons: [
            {
                key: 101,
                type: 'QUICK_REPLY',
                text: 'OK',
                value: '',
                example: '',
                flowAction: 'navigate',
            },
        ],
    });
    const copy = draftForCopy(edited);
    assert.ok(!('name' in copy));
    assert.equal(copy.headerPreview, undefined);
    assert.equal(copy.buttons[0]!.key, 1);
    assert.deepEqual(
        buildComponents({ ...copy, name: 'spring_2' }),
        buildComponents(edited),
    );
    // The template's own example is an address: chosen again.
    const own = draftForCopy({
        ...edited,
        headerHandle: 'https://cdn.example.com/a.jpg',
        cards: [{ ...emptyCard(1, []), handle: 'https://cdn.example.com/1' }],
    });
    assert.deepEqual(
        [
            own.headerKind,
            own.headerHandle,
            own.headerFile,
            own.cards[0]!.handle,
        ],
        ['IMAGE', '', '', ''],
    );
    assert.ok(validateDraft(t, { ...own, name: 'spring_2' }).header);
});
