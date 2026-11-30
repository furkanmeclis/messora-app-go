import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanInvite, REFERRAL_TABS } from './referrals.ts';

test('an invitation code is cleaned the way the API stores it', () => {
    assert.equal(cleanInvite(' k7m2-qx9p '), 'K7M2QX9P');
    assert.equal(cleanInvite('ABC'), undefined);
    assert.equal(cleanInvite('a'.repeat(17)), undefined);
    assert.equal(cleanInvite('ab$cd-ef'), undefined);
    assert.equal(cleanInvite(['K7M2QX9P']), undefined);
    assert.equal(cleanInvite(undefined), undefined);
});

test('the review queue is the admin page’s first tab', () => {
    assert.equal(REFERRAL_TABS[0], 'review');
});
