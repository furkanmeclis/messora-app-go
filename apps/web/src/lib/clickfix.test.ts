import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    choicesOf,
    connectAddress,
    connectRequest,
    sameChoices,
    toggle,
} from './clickfix.ts';

const ID = '0197a3f0-0000-7000-8000-000000000001';

test('a connect request is read from the address and nothing else', () => {
    const req = connectRequest({
        client_id: 'clickfix',
        state: ['a&b', 'c'],
        next: 'https://example.com',
    });
    assert.deepEqual(req, { client_id: 'clickfix', state: 'a&b' });
    assert.equal(
        connectAddress(req),
        '/connect/clickfix?client_id=clickfix&state=a%26b',
    );
});

test('a kept request goes on by its id', () => {
    const req = connectRequest({ request: ID, client_id: 'other' });
    assert.deepEqual(req, { request_id: ID });
    assert.equal(connectAddress(req), `/connect/clickfix?request=${ID}`);
    assert.deepEqual(connectRequest({ request: 'x' }), {});
});

test('a newly opened number stays with Messora', () => {
    const list = toggle([], ID, true);
    assert.deepEqual(list, [{ id: ID, ai: 'messora', automations: 'messora' }]);
    assert.deepEqual(toggle(list, ID, false), []);
    assert.equal(toggle(list, ID, true), list);
});

test('the same choices in another order are the same', () => {
    const a = choicesOf([
        {
            id: '1',
            display_phone_number: '',
            verified_name: '',
            ai_replies: 'clickfix',
            automations: 'off',
        },
    ]);
    const b = toggle(a, '2', true);
    assert.ok(sameChoices(b, [...b].reverse()));
    assert.ok(!sameChoices(a, b));
});
