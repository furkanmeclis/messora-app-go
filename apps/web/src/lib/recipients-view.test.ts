import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readRecipientsView, recipientsQuery } from './recipients-view.ts';

const ID = '019a8c2e-4f1b-7a05-9c3d-5e7a10000005';

test('a view survives the address', () => {
    const view = {
        q: 'ada',
        statuses: ['failed', 'ecosystem_limit'],
        adv: { tag_id: ID, attr_key: 'city', attr_value: 'İzmir' },
        sort: 'name',
        page: 3,
        limit: 100,
    };
    const query = recipientsQuery('tab=x&page=9', view);
    assert.equal(new URLSearchParams(query).get('tab'), 'x');
    assert.deepEqual(readRecipientsView(new URLSearchParams(query)), view);
});

test('the plain list leaves the address clean and bad values are ignored', () => {
    const plain = readRecipientsView(new URLSearchParams());
    assert.equal(recipientsQuery('q=a&page=2', plain), '');
    assert.deepEqual(
        readRecipientsView(
            new URLSearchParams(
                'status=nope&tag=1&page=-1&limit=9999&sort=a b',
            ),
        ),
        plain,
    );
});
