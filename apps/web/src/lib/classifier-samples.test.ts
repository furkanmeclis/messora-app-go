import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import {
    contactFields,
    curlAnswer,
    curlRequest,
    exampleAnswer,
    exampleRequest,
    LIMITS,
    pretty,
    sampleDepartments,
    sampleService,
    SAMPLE_FILES,
    SAMPLE_LANGUAGES,
    type ExampleInput,
} from './classifier-samples.ts';

// The samples as files for the backend's tests, which compare the examples
// with the real request and run the services (samples_test.go).
const FIXTURES = new URL(
    '../../../backend/internal/modules/departments/testdata/samples/',
    import.meta.url,
);
const HELP = new URL('../../../website/src/content/help/', import.meta.url);
const update = !!process.env.UPDATE_SAMPLES;

const dept = (n: number, code: string, name: string, is_default = false) => ({
    id: `01a20000-0000-7000-8000-0000000001${String(n).padStart(2, '0')}`,
    code,
    name,
    is_default,
});
const DEPARTMENTS = [
    dept(1, 'support', 'Support', true),
    dept(2, 'returns', "Returns & 'exchanges'"),
];
const O = {
    returns: 'returns',
    rest: 'support',
    apiBase: 'https://acme.messora.tech/api/v1',
};
const INPUT: ExampleInput = {
    mode: 'direct',
    text: 'I want to return order 10482',
    sendPhone: true,
    fields: ['customer_no', 'branch'],
    waitSeconds: 60,
    departments: DEPARTMENTS,
};

const fixtures: Record<string, string> = {
    'limits.json': pretty(LIMITS),
    'request.json': pretty(exampleRequest(INPUT)),
    'request-minimal.json': pretty(
        exampleRequest({ ...INPUT, sendPhone: false, fields: [] }),
    ),
    'event.json': pretty(exampleRequest({ ...INPUT, mode: 'webhook' })),
    'answer.json': pretty(exampleAnswer('returns')),
    'direct/request.sh': curlRequest(
        'https://erp.example.com/messora/route',
        exampleRequest(INPUT),
    ),
    'webhook/answer.sh': curlAnswer(O.apiBase, 'returns'),
};
for (const mode of ['direct', 'webhook'] as const)
    for (const l of SAMPLE_LANGUAGES)
        fixtures[`${mode}/${SAMPLE_FILES[l]}`] = sampleService(l, mode, O);

test('the backend tests the samples the panel shows', () => {
    for (const [name, text] of Object.entries(fixtures)) {
        const file = new URL(name, FIXTURES);
        const want = `${text.trimEnd()}\n`;
        if (update) {
            mkdirSync(new URL('.', file), { recursive: true });
            writeFileSync(file, want);
        }
        assert.equal(
            readFileSync(file, 'utf8'),
            want,
            `${name} is stale: run UPDATE_SAMPLES=1 npm run test:unit`,
        );
    }
});

test('the example follows the settings of the form', () => {
    const contact = (o: Partial<ExampleInput>) =>
        (exampleRequest({ ...INPUT, ...o }) as { contact: object }).contact;
    assert.ok('phone' in contact({}));
    assert.ok(!('phone' in contact({ sendPhone: false })));
    assert.deepEqual(
        contact({ fields: contactFields(' plan, branch ,, plan') }),
        {
            ...contact({}),
            custom_fields: { branch: 'C-1042', plan: 'C-1042' },
        },
    );
    const event = exampleRequest({
        ...INPUT,
        mode: 'webhook',
        waitSeconds: 90,
    }) as { data: { answer_before: string } };
    assert.equal(event.data.answer_before, '2026-12-22T09:31:34Z');
});

test('the samples choose between the own departments', () => {
    const codes = (d: Parameters<typeof sampleDepartments>[0]) => {
        const r = sampleDepartments(d);
        return r && [r.returns.code, r.rest.code];
    };
    assert.deepEqual(codes(DEPARTMENTS), ['returns', 'support']);
    // By name, not only the first one that is not the default.
    assert.deepEqual(
        codes([
            dept(1, 'satis', 'Satış'),
            dept(2, 'genel', 'Genel', true),
            dept(3, 'd3', 'İade ve değişim'),
        ]),
        ['d3', 'genel'],
    );
    assert.deepEqual(codes([dept(1, 'one', 'One', true)]), ['one', 'one']);
    assert.equal(codes([]), null);
});

/** The help article's example: the codes and the message of its language. */
const ARTICLES = {
    tr: {
        text: '10482 numaralı siparişimi iade etmek istiyorum',
        departments: [
            dept(1, 'destek', 'Destek', true),
            dept(2, 'iade', 'İade'),
        ],
    },
    en: {
        text: 'I want to return order 10482',
        departments: [
            dept(1, 'support', 'Support', true),
            dept(2, 'returns', 'Returns'),
        ],
    },
};

for (const [lang, a] of Object.entries(ARTICLES)) {
    test(`the ${lang} help article shows the same examples`, () => {
        const md = readFileSync(
            new URL(`${lang}/departments.md`, HELP),
            'utf8',
        );
        const [rest, returns] = a.departments.map((d) => d.code) as [
            string,
            string,
        ];
        const o = { returns, rest, apiBase: O.apiBase };
        const request = exampleRequest({
            ...INPUT,
            ...a,
            fields: ['customer_no'],
        });
        for (const block of [
            `\`\`\`json\n${pretty(request)}\n\`\`\``,
            `\`\`\`json\n${pretty(exampleAnswer(returns))}\n\`\`\``,
            `\`\`\`js\n${sampleService('node', 'direct', o).trimEnd()}\n\`\`\``,
            `\`\`\`bash\n${curlAnswer(o.apiBase, returns)}\n\`\`\``,
        ])
            assert.ok(
                md.includes(block),
                `${lang}: missing or stale:\n${block}`,
            );
    });
}
