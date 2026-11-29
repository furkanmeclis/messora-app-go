import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageOf, resolveRecord, takeDeepLink } from './deep-link.ts';

type Loaded =
    { ok: true; data: string } | { ok: false; code: string; message: string };

const ID = '0b6f8a52-4c1e-4f7a-9d1e-2a3b4c5d6e7f';

test('takeDeepLink reads and drops ?id=', () => {
    assert.equal(takeDeepLink('http://x.test/templates'), null);
    assert.equal(takeDeepLink('http://x.test/templates?status=APPROVED'), null);
    assert.deepEqual(
        takeDeepLink(`http://x.test/templates?status=APPROVED&id=${ID}`),
        { id: ID, url: 'http://x.test/templates?status=APPROVED' },
    );
    assert.deepEqual(
        takeDeepLink(`http://x.test/settings/team?id=${ID.toUpperCase()}`),
        { id: ID, url: 'http://x.test/settings/team' },
    );
});

test('takeDeepLink reports a malformed id as null, still dropping it', () => {
    for (const bad of ['', 'nope', `${ID}x`, '1 OR 1=1', `${ID.slice(1)}`]) {
        const got = takeDeepLink(
            `http://x.test/settings/webhooks?id=${encodeURIComponent(bad)}`,
        );
        assert.deepEqual(got, {
            id: null,
            url: 'http://x.test/settings/webhooks',
        });
    }
});

test('pageOf finds the page of a row', () => {
    assert.equal(pageOf(0, 25), 1);
    assert.equal(pageOf(24, 25), 1);
    assert.equal(pageOf(25, 25), 2);
    assert.equal(pageOf(-1, 25), 1);
    assert.equal(pageOf(3, 0), 1);
});

test('resolveRecord uses the loaded rows first', async () => {
    let calls = 0;
    const got = await resolveRecord<string, Loaded>(
        ID,
        (id) => (id === ID ? 'row' : undefined),
        async () => {
            calls++;
            return { ok: true as const, data: 'api' };
        },
    );
    assert.deepEqual(got, { kind: 'found', record: 'row' });
    assert.equal(calls, 0);
});

test('resolveRecord loads a record the rows do not hold', async () => {
    const got = await resolveRecord<string, Loaded>(
        ID,
        () => undefined,
        async (id) => ({ ok: true as const, data: `api:${id}` }),
    );
    assert.deepEqual(got, { kind: 'found', record: `api:${ID}` });
});

test('resolveRecord is missing only on NOT_FOUND', async () => {
    const notFound = { ok: false as const, code: 'NOT_FOUND', message: 'x' };
    assert.deepEqual(
        await resolveRecord(
            ID,
            () => undefined,
            async () => notFound,
        ),
        { kind: 'missing' },
    );
    // Without a loader the rows are the whole list.
    assert.deepEqual(await resolveRecord(ID, () => undefined), {
        kind: 'missing',
    });
    const forbidden = { ok: false as const, code: 'FORBIDDEN', message: 'no' };
    assert.deepEqual(
        await resolveRecord(
            ID,
            () => undefined,
            async () => forbidden,
        ),
        { kind: 'error', result: forbidden },
    );
});
