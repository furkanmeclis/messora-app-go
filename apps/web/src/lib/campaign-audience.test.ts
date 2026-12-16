import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presetAudience } from './campaign-audience.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const lists = { groups: [{ id: A }], segments: [{ id: B }] };

test('a link preselects an existing group or segment', () => {
    assert.deepEqual(presetAudience({ group: A }, lists), {
        kind: 'group',
        id: A,
    });
    assert.deepEqual(presetAudience({ segment: B }, lists), {
        kind: 'segment',
        id: B,
    });
});

test('unknown, deleted and unreadable ids preselect nothing', () => {
    assert.equal(presetAudience({}, lists), null);
    assert.equal(presetAudience({ group: B }, lists), null);
    assert.equal(presetAudience({ segment: A }, lists), null);
    assert.equal(presetAudience({ group: 'x' }, lists), null);
    assert.equal(
        presetAudience(
            { group: A, segment: B },
            { groups: null, segments: null },
        ),
        null,
    );
    // A deleted group next to a segment that exists.
    assert.deepEqual(presetAudience({ group: B, segment: B }, lists), {
        kind: 'segment',
        id: B,
    });
});
