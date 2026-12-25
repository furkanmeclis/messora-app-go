import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    endedSession,
    guardedFetch,
    isActionRequest,
    isPageRequest,
} from './action-guard.ts';

const action = { method: 'POST', headers: { 'Next-Action': 'abc' } };
const signedOut = () =>
    new Response(null, { headers: { 'x-action-redirect': '/login;push' } });

test('only server actions are guarded', () => {
    assert.equal(isActionRequest('/x', action), true);
    assert.equal(isActionRequest('/x', { method: 'POST' }), false);
    assert.equal(isActionRequest('/x'), false);
});

test('an ended session is told from other redirects', () => {
    assert.equal(endedSession(signedOut()), true);
    for (const to of ['/contacts;push', '/login?account_deleted=1;push'])
        assert.equal(
            endedSession(
                new Response(null, { headers: { 'x-action-redirect': to } }),
            ),
            false,
        );
    assert.equal(endedSession(new Response('ok')), false);
});

test('a save made offline goes out once, when the connection is back', async () => {
    let online = false;
    let calls = 0;
    const f = guardedFetch({
        fetch: async () => (calls++, new Response('ok')),
        online: () => online,
        whenOnline: async () => {
            assert.equal(calls, 0);
            online = true;
        },
        signIn: async () => false,
    });
    assert.equal(await (await f('/contacts/1', action)).text(), 'ok');
    assert.equal(calls, 1);
});

test('after signing in again the same request is sent', async () => {
    const answers = [signedOut(), new Response('saved')];
    let asked = 0;
    const f = guardedFetch({
        fetch: async () => answers.shift()!,
        online: () => true,
        whenOnline: async () => {},
        signIn: async () => (asked++, true),
    });
    assert.equal(await (await f('/contacts/1', action)).text(), 'saved');
    assert.equal(asked, 1);
});

test('giving up follows the redirect to the sign-in page', async () => {
    const f = guardedFetch({
        fetch: async () => signedOut(),
        online: () => true,
        whenOnline: async () => {},
        signIn: async () => false,
    });
    assert.equal(endedSession(await f('/contacts/1', action)), true);
});

test('a page refresh waits for the connection instead of failing', async () => {
    const page = { headers: { rsc: '1' } };
    assert.equal(isPageRequest('/inbox', page), true);
    assert.equal(isPageRequest('/inbox', action), false);
    assert.equal(
        isPageRequest('/inbox', {
            headers: { rsc: '1', 'next-router-prefetch': '1' },
        }),
        false,
    );
    let online = true;
    let calls = 0;
    const f = guardedFetch({
        fetch: async () => {
            // The line drops while the first request is on its way.
            if (++calls === 1) {
                online = false;
                throw new TypeError('Failed to fetch');
            }
            return new Response('ok');
        },
        online: () => online,
        whenOnline: async (waiting) => {
            assert.equal(waiting, 'page');
            online = true;
        },
        signIn: async () => false,
    });
    assert.equal(await (await f('/inbox', page)).text(), 'ok');
    assert.equal(calls, 2);
});
