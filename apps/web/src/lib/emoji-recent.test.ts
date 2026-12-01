import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    pushRecent,
    readRecent,
    readSkinTone,
    RECENT_KEY,
    RECENT_MAX,
    rememberEmoji,
    saveSkinTone,
    SKIN_TONE_KEY,
} from './emoji-recent.ts';

function memory(init: Record<string, string> = {}) {
    const m = new Map(Object.entries(init));
    return {
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => void m.set(k, v),
        map: m,
    };
}

test('pushRecent moves the emoji to the front without duplicates', () => {
    assert.deepEqual(pushRecent([], '👍'), ['👍']);
    assert.deepEqual(pushRecent(['❤️', '👍', '😂'], '👍'), ['👍', '❤️', '😂']);
    assert.deepEqual(pushRecent(['a', 'b', 'c'], 'd', 3), ['d', 'a', 'b']);
    assert.deepEqual(pushRecent(['a'], ''), ['a']);
});

test('the recent list is capped', () => {
    let list: string[] = [];
    for (let i = 0; i < RECENT_MAX + 5; i++) list = pushRecent(list, `e${i}`);
    assert.equal(list.length, RECENT_MAX);
    assert.equal(list[0], `e${RECENT_MAX + 4}`);
});

test('rememberEmoji stores the list; readRecent ignores junk', () => {
    const s = memory();
    assert.deepEqual(readRecent(s), []);
    rememberEmoji('🎉', s);
    assert.deepEqual(rememberEmoji('🙏', s), ['🙏', '🎉']);
    assert.deepEqual(readRecent(s), ['🙏', '🎉']);
    assert.equal(s.map.get(RECENT_KEY), JSON.stringify(['🙏', '🎉']));

    assert.deepEqual(readRecent(memory({ [RECENT_KEY]: 'not json' })), []);
    assert.deepEqual(readRecent(memory({ [RECENT_KEY]: '{"a":1}' })), []);
    assert.deepEqual(
        readRecent(
            memory({ [RECENT_KEY]: JSON.stringify(['👍', 3, '', null]) }),
        ),
        ['👍'],
    );
    assert.deepEqual(readRecent(null), []);
});

test('storage failures do not break the picker', () => {
    const broken = {
        getItem: () => {
            throw new Error('blocked');
        },
        setItem: () => {
            throw new Error('full');
        },
    };
    assert.deepEqual(readRecent(broken), []);
    assert.deepEqual(rememberEmoji('👍', broken), ['👍']);
    assert.equal(readSkinTone(broken), 'none');
    saveSkinTone('dark', broken);
});

test('the skin tone is kept and validated', () => {
    const s = memory();
    assert.equal(readSkinTone(s), 'none');
    saveSkinTone('medium-dark', s);
    assert.equal(readSkinTone(s), 'medium-dark');
    assert.equal(readSkinTone(memory({ [SKIN_TONE_KEY]: 'purple' })), 'none');
});
