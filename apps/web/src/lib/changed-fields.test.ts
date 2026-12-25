import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedFields } from './changed-fields.ts';

test('only what was changed is sent', () => {
    const base = { name: 'A', params: { x: '1' }, priority: 'low' };
    assert.deepEqual(changedFields(base, { ...base, params: { x: '2' } }), {
        params: { x: '2' },
    });
    assert.deepEqual(changedFields(base, { ...base }), {});
    assert.deepEqual(changedFields(null, base), base);
});

test('fields that belong together go together', () => {
    const base = { name: 'A', template: 't1', params: { x: '1' } };
    assert.deepEqual(
        changedFields(base, { ...base, params: { x: '2' } }, [
            'template',
            'params',
        ]),
        { template: 't1', params: { x: '2' } },
    );
});
