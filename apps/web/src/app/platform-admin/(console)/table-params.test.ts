import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withRegion } from './table-params.ts';

test('the region filters become the API query', () => {
    const q = () => new URLSearchParams('page=1');
    assert.equal(
        withRegion(q(), {
            country: 'DE',
            country_source: 'derived',
        }).toString(),
        'page=1&country=DE&country_source=derived',
    );
    // "Needs review": regions nobody confirmed.
    assert.equal(
        withRegion(q(), { country_source: 'review' }).toString(),
        'page=1&country_source=derived&country_source=backfill',
    );
    assert.equal(
        withRegion(q(), { country: 'de', country_source: 'nope' }).toString(),
        'page=1&country=DE',
    );
    assert.equal(withRegion(q(), {}).toString(), 'page=1');
});
