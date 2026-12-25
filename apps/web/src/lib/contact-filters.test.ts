import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    activeContactFilters,
    contactBulkFilter,
    contactParams,
    parseContactFilters,
} from './contact-filters.ts';

const ID = '019a8c2e-4f1b-7a0c-9c3d-5e7a1000000c';

test('only known values of an address become filters', () => {
    const f = parseContactFilters(
        new URLSearchParams(
            `q= dogan &tag_id=${ID}&import_id=1&marketing_consent=maybe&opted_out=false&ai_profile=true&page=3`,
        ),
    );
    assert.equal(
        contactParams(f).toString(),
        `q=dogan&tag_id=${ID}&opted_out=false&ai_profile=true`,
    );
    assert.deepEqual(activeContactFilters(f), [
        'tag_id',
        'opted_out',
        'ai_profile',
    ]);
    assert.deepEqual(contactBulkFilter(f), {
        q: 'dogan',
        tag_id: ID,
        opted_out: false,
        ai_profile: true,
    });
});
