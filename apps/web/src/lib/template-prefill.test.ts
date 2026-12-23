import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missingFields, prefilled } from './template-prefill.ts';
import {
    emptyValues,
    issuesOf,
    paramsFromValues,
    shapeOf,
} from './templates.ts';
import type { Template } from './types';

const tpl = (components: unknown[], format = 'NAMED') =>
    ({ components, parameter_format: format }) as unknown as Template;

const contact = {
    name: 'Ada Örnek',
    phone: '+900000000000',
    email: null,
    attributes: { City: 'İzmir' },
};

test('named variables link to the contact fields of the same name', () => {
    const shape = shapeOf(
        tpl([
            { type: 'HEADER', format: 'TEXT', text: 'Hi {{customer_name}}' },
            {
                type: 'BODY',
                text: '{{first_name}}, {{city}}, {{email}}, {{order_no}}',
            },
        ]),
    );
    const v = prefilled(shape, contact);
    assert.deepEqual(v.header, { customer_name: '{{name}}' });
    // No e-mail address on the contact and no field called order_no.
    assert.deepEqual(v.body, {
        first_name: '{{first_name}}',
        city: '{{attr:City}}',
    });
    assert.deepEqual(
        issuesOf(v, shape).map((i) => (i.kind === 'value' ? i.slot : i.kind)),
        ['body:email', 'body:order_no'],
    );
});

test('numbered variables stay empty and keep their numbers', () => {
    const shape = shapeOf(
        tpl([{ type: 'BODY', text: '{{3}} then {{1}} then {{2}}' }], ''),
    );
    assert.deepEqual(prefilled(shape, contact), emptyValues());
    const v = emptyValues();
    v.body = { '1': 'one', '2': 'two', '3': 'three' };
    assert.deepEqual(paramsFromValues(v, shape).body, ['one', 'two', 'three']);
});

test('fields without a value are reported unless they have a replacement', () => {
    const shape = shapeOf(
        tpl(
            [
                { type: 'BODY', text: '{{1}} {{2}}' },
                {
                    type: 'BUTTONS',
                    buttons: [
                        { type: 'URL', url: 'https://example.com/{{1}}' },
                    ],
                },
            ],
            '',
        ),
    );
    const v = emptyValues();
    v.body = { '1': '{{name}}', '2': 'at {{email}}' };
    v.buttons = { 0: '{{var1}}' };
    assert.deepEqual(missingFields(v, shape, contact), ['email', 'var1']);
    v.fallback = { email: 'none', var1: 'x' };
    assert.deepEqual(missingFields(v, shape, contact), []);
});
