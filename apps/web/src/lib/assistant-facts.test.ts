import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    approvalFacts,
    stepProblem,
    toolTitle,
    type Words,
} from './assistant-facts.ts';

// The dictionaries import each other without file extensions.
registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (err) {
            if (!specifier.startsWith('.')) throw err;
            try {
                return next(`${specifier}.ts`, context);
            } catch {
                return next(`${specifier}/index.ts`, context);
            }
        }
    },
});
const { dictionaries } = await import('../i18n/messages/index.ts');
const { createTranslator } = await import('../i18n/translate.ts');
const { locales } = await import('../i18n/config.ts');

const tr = createTranslator(dictionaries.tr, 'tr');
const words = (records: Words['records'] = []): Words => ({
    t: tr,
    date: (iso) => `<${iso}>`,
    step: (s) => `[${s}]`,
    trigger: (s) => `[${s}]`,
    records,
});

/** The names of the catalogue's tools (docs/MCP.md). */
const catalogue = [
    ...readFileSync(
        new URL(
            '../../../backend/internal/modules/mcp/tools.go',
            import.meta.url,
        ),
        'utf8',
    ).matchAll(/\{Name: "([a-z0-9_]+)"/g),
].map((m) => m[1]!);

// A new tool needs its name in the panel and in the app, in six languages.
test('every tool of the catalogue has a name in every language', async () => {
    assert.ok(catalogue.length > 100, `${catalogue.length} tools read`);
    for (const app of ['web', 'mobile'])
        for (const locale of locales) {
            const { default: messages } = (await import(
                `../../../${app}/src/i18n/messages/${locale}/assistant.ts`
            )) as { default: { tools: Record<string, string> } };
            assert.deepEqual(
                catalogue.filter((n) => !messages.tools[n]?.trim()),
                [],
                `${app}, ${locale}: tools without a name`,
            );
            assert.deepEqual(
                Object.keys(messages.tools).filter(
                    (n) => !catalogue.includes(n),
                ),
                [],
                `${app}, ${locale}: names of tools that are gone`,
            );
        }
});

test('a tool is named in the panel’s language, never by its code', () => {
    assert.equal(
        toolTitle(tr, { name: 'list_automations', title: 'List automations' }),
        'Otomasyonlara bakma',
    );
    assert.equal(toolTitle(tr, { name: 'x_new', title: 'New' }), 'New');
    assert.equal(toolTitle(tr, { name: 'x_new' }), 'Çalışma alanında işlem');
});

test('a failed step is explained in words', () => {
    assert.equal(stepProblem(tr, 'NOT_FOUND'), 'Kayıt bulunamadı.');
    assert.equal(stepProblem(tr, 'SOMETHING_NEW'), 'Bu adım yapılamadı.');
    for (const l of locales) {
        const t = createTranslator(dictionaries[l], l);
        for (const code of ['VALIDATION_ERROR', 'CONTACT_EXISTS', undefined])
            assert.doesNotMatch(stepProblem(t, code), /[{}_]|assistant\./);
    }
});

const CONTACT = '019a8c2e-4f1b-7a02-9c3d-5e7a10000001';
const TAG = '019a8c2e-4f1b-7a02-9c3d-5e7a10000002';

test('the card says who, what and which record', () => {
    assert.deepEqual(
        approvalFacts(
            words([
                { id: CONTACT, name: 'Ayşe Örnek (+905321110001)' },
                { id: TAG, name: 'vip' },
            ]),
            'send_message',
            {
                contact_id: CONTACT,
                tag_id: TAG,
                offer_id: '019a8c2e-4f1b-7a02-9c3d-5e7a10000009',
                type: 'text',
                text: { body: 'Merhaba, siparişiniz yolda.' },
                scheduled_at: '2026-12-01T09:00:00Z',
                idempotency_key: 'k',
            },
        ),
        [
            { label: 'Kişi', value: 'Ayşe Örnek (+905321110001)' },
            { label: 'Etiket', value: 'vip' },
            { label: 'Teklif', value: '…10000009' },
            { label: 'Tür', value: 'Metin' },
            { label: 'Metin', value: 'Merhaba, siparişiniz yolda.' },
            { label: 'Zaman', value: '<2026-12-01T09:00:00Z>' },
        ],
    );
});

test('sending an AI draft shows its whole text, not a template', () => {
    const id = '019a8c2e-4f1b-7a02-9c3d-5e7a10000002';
    const name = 'Merhaba,\nsiparişiniz yarın kargoda.';
    assert.deepEqual(
        approvalFacts(words([{ id, name }]), 'accept_ai_draft', {
            draftId: id,
        }),
        [{ label: 'Taslak', value: name }],
    );
});

test('a fixed word of an argument is said in the reader’s language, in panel and app', async () => {
    const app = (await import(
        '../../../mobile/src/features/assistant/facts.ts' as string
    )) as { approvalFacts: typeof approvalFacts };
    const values = readFileSync(
        new URL(
            '../../../backend/internal/modules/assistant/testdata/card_values.txt',
            import.meta.url,
        ),
        'utf8',
    )
        .trim()
        .split('\n')
        .map((l) => l.split(' ') as [string, string]);
    assert.ok(values.length > 100, `${values.length} values read`);
    for (const locale of locales) {
        const { default: messages } = (await import(
            `../../../mobile/src/i18n/messages/${locale}/assistant.ts`
        )) as { default: { values: Record<string, string> } };
        const t = createTranslator(dictionaries[locale], locale);
        assert.deepEqual(
            values.filter(
                ([key, v]) =>
                    !dictionaries[locale].assistant.values[
                        v.toLowerCase() as never
                    ] ||
                    !messages.values[v.toLowerCase()] ||
                    [approvalFacts, app.approvalFacts].some(
                        (facts) =>
                            facts({ ...words(), t }, 'any_tool', {
                                [key]: v,
                            })[0]!.value !==
                            dictionaries[locale].assistant.values[
                                v.toLowerCase() as never
                            ],
                    ),
            ),
            [],
            locale,
        );
    }
});

test('what a button means and a template’s language are said in words', () => {
    assert.deepEqual(
        approvalFacts(words(), 'any_tool', {
            reaction_map: { İlgilenmiyorum: 'negative' },
            template: {
                name: 'ornek',
                language: { code: 'tr' },
            },
        }).map((f) => f.value),
        ['İlgilenmiyorum: Olumsuz', 'ornek (Dil: tr)'],
    );
});

test('starting a campaign shows the estimated cost, and never 0 for an unknown one', async () => {
    const app = (await import(
        '../../../mobile/src/features/assistant/facts.ts' as string
    )) as { approvalFacts: typeof approvalFacts };
    for (const facts of [approvalFacts, app.approvalFacts]) {
        const said = (cost?: Words['cost']) =>
            facts(
                { ...words(), cost, money: (a, c) => `${a} ${c}` },
                'schedule_campaign',
                {},
            ).map((f) => `${f.label}: ${f.value}`);
        assert.deepEqual(
            said({ amount: '44.69', currency: 'USD', unpriced: 0 }),
            ['Tahmini Meta maliyeti: 44.69 USD'],
        );
        assert.deepEqual(
            said({ amount: '44.69', currency: 'USD', unpriced: 3 }),
            ['Tahmini Meta maliyeti: En az 44.69 USD'],
        );
        assert.deepEqual(said({ amount: null, currency: '', unpriced: 9 }), [
            'Tahmini Meta maliyeti: Bilinmiyor',
        ]);
        // A server that does not send it: no line.
        assert.deepEqual(said(), []);
    }
});

test('nothing is left out: unnamed fields, cleared values, nested parts', () => {
    assert.deepEqual(
        approvalFacts(words(), 'update_campaign_draft', {
            version: 3,
            description: '',
            tags: [],
            clear_offer: true,
            clear_max_mps: false,
            template: { name: 'kargo', language: 'tr', odd_field: 1 },
            attributes: { renk: 'mavi' },
        }),
        [
            { label: 'Diğer alan (version)', value: '3' },
            { label: 'Açıklama', value: 'Boşaltılacak' },
            { label: 'Etiket', value: 'Boşaltılacak' },
            { label: 'Teklif', value: 'Boşaltılacak' },
            {
                label: 'Şablon',
                value: 'kargo (Dil: tr, Diğer alan (odd_field): 1)',
            },
            { label: 'Ek alanlar', value: 'renk: mavi' },
        ],
    );
});

test('an automation shows what its steps do and say', () => {
    const [fact] = approvalFacts(words(), 'create_automation', {
        steps: [
            { type: 'reply', text: 'Merhaba!' },
            {
                type: 'condition',
                if: { field: 'tag', operator: 'equals', value: 'vip' },
                then: [{ type: 'mute', seconds: 60 }],
                else: [],
            },
        ],
    });
    assert.deepEqual(fact?.value.split('\n'), [
        '1. [reply] (Metin: Merhaba!)',
        '2. [condition] (Koşul: tag equals vip)',
        '2 Koşul sağlanırsa:',
        '2.1. [mute] (Bekleme: 60)',
    ]);
});

test('long lists say how many more there are; raw JSON never shows', () => {
    const ids = Array.from({ length: 25 }, (_, i) => `n${i}`);
    const [names, odd] = approvalFacts(words(), 'x', {
        tags: ids,
        odd: { a: { b: [{ c: true }] } },
    });
    assert.match(names!.value, /n19 ve 5 kayıt daha$/);
    assert.doesNotMatch(odd!.value, /[{}"[\]]/);
    assert.match(odd!.value, /Evet/);
});

test('the card says how many people a call reaches, or that nobody knows', () => {
    const people = (count: number | null) =>
        approvalFacts({ ...words(), people: { count } }, 'cancel_campaign', {});
    assert.deepEqual(people(480), [{ label: 'Etkilenen kişi', value: '480' }]);
    assert.deepEqual(people(null), [
        { label: 'Etkilenen kişi', value: 'Bilinmiyor' },
    ]);
});
