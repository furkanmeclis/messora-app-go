import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holdActions, SIGNED_OUT } from './offline.ts';

const action = { headers: { 'Next-Action': 'x' } };
const never = () => new Promise<void>(() => {});

test('a server action waits for the connection and is sent once', async () => {
    let online = false;
    let back = () => {};
    const sent: string[] = [];
    const send = holdActions(
        async (input) => {
            sent.push(String(input));
            return new Response();
        },
        {
            online: () => online,
            untilOnline: () => new Promise((r) => (back = r)),
            untilSignedIn: never,
        },
    );
    const saving = send('/settings', action);
    await send('/bff/search');
    assert.deepEqual(sent, ['/bff/search']);
    online = true;
    back();
    await saving;
    assert.deepEqual(sent, ['/bff/search', '/settings']);
    await send('/settings', action);
    assert.equal(sent.length, 3);
});

test('an action of an ended session is sent again after signing in', async () => {
    let signedIn = false;
    let asked = 0;
    const send = holdActions(
        async () =>
            signedIn
                ? new Response('saved')
                : new Response(null, {
                      headers: { 'x-action-redirect': `${SIGNED_OUT};push` },
                  }),
        {
            online: () => true,
            untilOnline: never,
            untilSignedIn: async () => {
                asked++;
                signedIn = true;
            },
        },
    );
    assert.equal(await (await send('/settings', action)).text(), 'saved');
    assert.equal(asked, 1);
});

test('signing out on purpose is not held back', async () => {
    const send = holdActions(
        async () =>
            new Response(null, {
                headers: { 'x-action-redirect': '/login;push' },
            }),
        { online: () => true, untilOnline: never, untilSignedIn: never },
    );
    await send('/', action);
});
