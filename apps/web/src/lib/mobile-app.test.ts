import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    appArgument,
    needsAppPrompt,
    PROMPT_FIRST_DELAY_MS,
    PROMPT_INTERVAL_MS,
    readPromptState,
    shouldShowAppPrompt,
    smartBannerContent,
} from './mobile-app.ts';

const SAFARI_IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const CHROME_IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const MAC_SAFARI =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const MAC_CHROME =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WINDOWS =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ANDROID =
    'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test('appArgument only for pages the app opens', () => {
    const o = 'https://app.messora.tech';
    assert.equal(appArgument(o, '/inbox/123'), o + '/inbox/123');
    assert.equal(appArgument(o, '/'), o + '/');
    assert.equal(appArgument(o, '/invite?token=abc'), o + '/invite?token=abc');
    assert.equal(appArgument(o, '/invite'), undefined);
    assert.equal(appArgument(o, '/settings/billing'), undefined);
    assert.equal(appArgument('javascript:x', '/inbox'), undefined);
});

test('smartBannerContent', () => {
    assert.equal(smartBannerContent(), 'app-id=6842808570');
    assert.equal(
        smartBannerContent('https://app.messora.tech/inbox'),
        'app-id=6842808570, app-argument=https://app.messora.tech/inbox',
    );
});

test('needsAppPrompt: Apple devices without the Smart App Banner', () => {
    const d = (userAgent: string, maxTouchPoints = 0) => ({
        userAgent,
        maxTouchPoints,
    });
    assert.equal(needsAppPrompt(d(SAFARI_IPHONE, 5)), false);
    assert.equal(needsAppPrompt(d(CHROME_IPHONE, 5)), true);
    // iPad Safari asks for the desktop site.
    assert.equal(needsAppPrompt(d(MAC_SAFARI, 5)), false);
    assert.equal(needsAppPrompt(d(MAC_SAFARI)), true);
    assert.equal(needsAppPrompt(d(MAC_CHROME)), true);
    assert.equal(needsAppPrompt(d(WINDOWS)), false);
    assert.equal(needsAppPrompt(d(ANDROID, 5)), false);
});

test('shouldShowAppPrompt: delay, weekly, dismissal, quiet pages', () => {
    const now = 10 * PROMPT_INTERVAL_MS;
    const ready = { firstSeen: now - PROMPT_FIRST_DELAY_MS };
    assert.equal(shouldShowAppPrompt({}, 'u1', '/inbox', now), false);
    assert.equal(
        shouldShowAppPrompt({ firstSeen: now - 1000 }, 'u1', '/inbox', now),
        false,
    );
    assert.equal(shouldShowAppPrompt(ready, 'u1', '/inbox', now), true);
    assert.equal(shouldShowAppPrompt(ready, 'u1', '/welcome', now), false);
    assert.equal(
        shouldShowAppPrompt(
            { ...ready, lastShown: now - PROMPT_INTERVAL_MS + 1 },
            'u1',
            '/inbox',
            now,
        ),
        false,
    );
    assert.equal(
        shouldShowAppPrompt(
            { ...ready, lastShown: now - PROMPT_INTERVAL_MS },
            'u1',
            '/inbox',
            now,
        ),
        true,
    );
    const dismissed = { ...ready, dismissed: ['u1'] };
    assert.equal(shouldShowAppPrompt(dismissed, 'u1', '/inbox', now), false);
    assert.equal(shouldShowAppPrompt(dismissed, 'u2', '/inbox', now), true);
});

test('readPromptState drops malformed values', () => {
    assert.deepEqual(readPromptState(null), {
        firstSeen: undefined,
        lastShown: undefined,
        dismissed: undefined,
    });
    assert.deepEqual(readPromptState('nope'), {});
    assert.deepEqual(
        readPromptState('{"firstSeen":"x","lastShown":5,"dismissed":["a",1]}'),
        { firstSeen: undefined, lastShown: 5, dismissed: ['a'] },
    );
});
