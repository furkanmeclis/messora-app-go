import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstSteps } from './first-steps.ts';

const none = {
    phones: [],
    conversations: 0,
    contacts: 0,
    people: 1,
    campaigns: 0,
};
const phone = (display_phone_number: string, is_default = false) => ({
    display_phone_number,
    is_default,
});

test('a new company has every step open and nothing to measure', () => {
    const s = firstSteps(none)!;
    assert.equal(s.empty, true);
    assert.equal(s.phone, '');
    assert.deepEqual(
        s.steps.map((x) => x.key),
        ['number', 'message', 'contacts', 'team', 'campaign'],
    );
    assert.ok(s.steps.every((x) => !x.done));
});

test('steps are ticked from what is there', () => {
    const s = firstSteps({
        ...none,
        phones: [phone('+90 1'), phone('+90 2', true)],
        conversations: 1,
        // The person who wrote is the only contact.
        contacts: 1,
    })!;
    assert.equal(s.phone, '+90 2');
    assert.equal(s.empty, false);
    assert.deepEqual(
        s.steps.filter((x) => x.done).map((x) => x.key),
        ['number', 'message'],
    );
});

test('the list goes away when all is done', () => {
    assert.equal(
        firstSteps({
            phones: [phone('+90 1')],
            conversations: 1,
            contacts: 2,
            people: 2,
            campaigns: 1,
        }),
        null,
    );
});
