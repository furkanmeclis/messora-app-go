import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    assumedLimit,
    deliveryError,
    messagingLimit,
    numberLimit,
    rejectionReason,
    throughputLevel,
} from './meta-terms.ts';
import type { Translate } from './translate';

// The key and its variables instead of a text.
const t: Translate = (key, vars) =>
    vars ? `${key} ${JSON.stringify(vars)}` : key;

test('a messaging limit reads as people per day', () => {
    assert.equal(
        messagingLimit(t, 'TIER_250'),
        'channels.numbers.perDay {"count":250}',
    );
    assert.equal(
        messagingLimit(t, 'TIER_10K'),
        'channels.numbers.perDay {"count":10000}',
    );
    assert.equal(
        messagingLimit(t, 'TIER_UNLIMITED'),
        'channels.numbers.unlimited',
    );
    assert.equal(messagingLimit(t, 'SOMETHING'), 'SOMETHING');
});

test('a limit Meta has not reported is named as such, with the default', () => {
    const unknown = { tier: 'TIER_NOT_SET', limit: 250, assumed: true };
    assert.equal(
        assumedLimit(t, unknown),
        'channels.numbers.limitAssumed {"count":250}',
    );
    assert.equal(
        numberLimit(t, {
            messaging_limit: 'TIER_NOT_SET',
            campaign_limit: unknown,
        }),
        '',
    );
    // Another number of the account knows the limit they share.
    const shared = { tier: 'TIER_2K', limit: 2000, assumed: false };
    assert.equal(assumedLimit(t, shared), null);
    assert.equal(
        numberLimit(t, { messaging_limit: '', campaign_limit: shared }),
        'channels.numbers.perDay {"count":2000}',
    );
    // An older server does not say.
    assert.equal(assumedLimit(t, undefined), null);
    assert.equal(numberLimit(t, { messaging_limit: '' }), '');
    assert.equal(
        numberLimit(t, { messaging_limit: 'TIER_UNLIMITED' }),
        'channels.numbers.unlimited',
    );
});

test('known codes are named, unknown ones stay as Meta sent them', () => {
    assert.equal(
        throughputLevel(t, 'STANDARD'),
        'channels.numbers.throughputs.STANDARD',
    );
    assert.equal(throughputLevel(t, 'NEW'), 'NEW');
    assert.equal(
        rejectionReason(t, 'PROMOTIONAL'),
        'templates.rejections.PROMOTIONAL',
    );
    assert.equal(rejectionReason(t, 'OTHER'), 'OTHER');
    assert.equal(
        deliveryError(t, '131047', 'Re-engagement message'),
        'inbox.failures.131047',
    );
    assert.equal(
        deliveryError(t, '131062', 'Business-scoped user id not allowed'),
        'inbox.failures.131062',
    );
    assert.equal(
        deliveryError(t, 'CONTACT_NOT_REACHABLE', 'English'),
        'inbox.failures.CONTACT_NOT_REACHABLE',
    );
    assert.equal(deliveryError(t, '999', 'Some title'), 'Some title');
    assert.equal(deliveryError(t, null, null), '');
});
