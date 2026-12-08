import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTurnstilePage } from './turnstile.ts';

test('only the sign-up and password-reset pages load Turnstile', () => {
    assert.equal(isTurnstilePage('/signup'), true);
    assert.equal(isTurnstilePage('/signup/'), true);
    assert.equal(isTurnstilePage('/forgot-password'), true);
    assert.equal(isTurnstilePage('/login'), false);
    assert.equal(isTurnstilePage('/reset-password'), false);
    assert.equal(isTurnstilePage('/signup-extra'), false);
    assert.equal(isTurnstilePage('/'), false);
});
