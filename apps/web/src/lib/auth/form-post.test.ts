import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveOnPage, readAppleAnswer } from './form-post.ts';

const form = (v: Record<string, string>) => {
    const f = new FormData();
    for (const [k, x] of Object.entries(v)) f.set(k, x);
    return f;
};
const state = 'mso_0123456789abcdef0123';

test('the code, the state and the name of the first consent', () => {
    assert.deepEqual(
        readAppleAnswer(
            form({
                code: 'c1',
                state,
                id_token: 'ignored',
                user: JSON.stringify({
                    name: { firstName: 'Ayşe', lastName: 'Yılmaz' },
                    email: 'x@privaterelay.appleid.com',
                }),
            }),
        ),
        { kind: 'code', code: 'c1', state, name: 'Ayşe Yılmaz' },
    );
});

test('later sign-ins have no name; a broken one does not stop them', () => {
    for (const user of ['', '{', 'null', '[]', '{"name":{"firstName":7}}']) {
        assert.deepEqual(readAppleAnswer(form({ code: 'c1', state, user })), {
            kind: 'code',
            code: 'c1',
            state,
            name: undefined,
        });
    }
});

test('cancelling at Apple and incomplete posts', () => {
    assert.deepEqual(
        readAppleAnswer(form({ error: 'user_cancelled_authorize', state })),
        { kind: 'denied' },
    );
    assert.deepEqual(readAppleAnswer(form({ code: 'c1' })), {
        kind: 'invalid',
    });
    assert.deepEqual(readAppleAnswer(form({ state })), { kind: 'invalid' });
    assert.deepEqual(readAppleAnswer(form({ code: 'x'.repeat(2049), state })), {
        kind: 'invalid',
    });
});

test('the page that moves on escapes its address', () => {
    const html = moveOnPage(
        'https://app.example.com/inbox?a=1&b="><script>',
        'Weiter',
    );
    assert.ok(!html.includes('<script>'));
    assert.ok(
        html.includes(
            'content="0;url=https://app.example.com/inbox?a=1&#38;b=&#34;&#62;&#60;script&#62;"',
        ),
    );
    assert.ok(html.includes('>Weiter</a>'));
});
