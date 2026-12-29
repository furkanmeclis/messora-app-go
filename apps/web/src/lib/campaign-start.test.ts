import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suggestedStart } from './campaign-start.ts';

const now = Date.parse('2026-11-25T09:00:00Z');
const draft = (at?: string | null) => ({
    status: 'draft',
    suggested_start_at: at,
});

test('a suggested start is offered while it is ahead', () => {
    const at = '2026-11-26T07:00:00Z';
    assert.deepEqual(suggestedStart(draft(at), now), { at, passed: false });
});

test('one that is over, or within a minute, has passed', () => {
    for (const at of ['2026-11-25T08:00:00Z', '2026-11-25T09:00:30Z'])
        assert.equal(suggestedStart(draft(at), now)?.passed, true);
});

test('only drafts have one', () => {
    assert.equal(suggestedStart(undefined, now), null);
    assert.equal(suggestedStart(draft(), now), null);
    assert.equal(suggestedStart(draft(null), now), null);
    assert.equal(
        suggestedStart(
            { ...draft('2026-11-26T07:00:00Z'), status: 'scheduled' },
            now,
        ),
        null,
    );
});
