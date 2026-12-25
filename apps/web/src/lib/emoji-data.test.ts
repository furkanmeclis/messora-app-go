import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    MAX_EMOJI_VERSION,
    localTags,
    toPickerData,
    turkishTags,
    type RawEmoji,
    type RawGroup,
} from './emoji-data.ts';

const groups: RawGroup[] = [
    { key: 'smileys-emotion', message: 'smileys & emotion', order: 0 },
    { key: 'people-body', message: 'people & body', order: 1 },
    { key: 'component', message: 'components', order: 2 },
    { key: 'flags', message: 'flags', order: 9 },
];
const tones = {
    light: 'Light',
    'medium-light': 'Medium-light',
    medium: 'Medium',
    'medium-dark': 'Medium-dark',
    dark: 'Dark',
};

test('turkishTags adds Turkish words for labels and tags', () => {
    assert.deepEqual(turkishTags('red heart', ['heart']), ['kalp']);
    assert.ok(turkishTags('thumbs up', ['good', 'like']).includes('beğen'));
    assert.deepEqual(turkishTags('zzz', []), []);
});

test('localTags adds words in the language of the panel only', () => {
    assert.deepEqual(localTags('red heart', ['heart'], 'de'), ['herz']);
    assert.deepEqual(localTags('red heart', ['heart'], 'es'), ['corazón']);
    assert.deepEqual(localTags('red heart', ['heart'], 'en'), []);
    assert.deepEqual(localTags('zzz', [], 'fr'), []);
});

test('toPickerData keeps shown groups, caps versions and maps skins', () => {
    const raw: RawEmoji[] = [
        {
            emoji: '👍',
            label: 'thumbs up',
            group: 1,
            version: 0.6,
            tags: ['like'],
            skins: [
                { emoji: '👍🏻', tone: 1 },
                { emoji: '👍🏼', tone: 2 },
                { emoji: '👍🏽', tone: 3 },
                { emoji: '👍🏾', tone: 4 },
                { emoji: '👍🏿', tone: 5 },
            ],
        },
        { emoji: '🏻', label: 'light skin tone', group: 2, version: 1 },
        { emoji: '🫨', label: 'shaking face', group: 0, version: 15 },
        { emoji: '🙂‍↔️', label: 'head shaking', group: 0, version: 15.1 },
        {
            emoji: '🇹🇷',
            label: 'flag: Türkiye',
            group: 9,
            subgroup: 98,
            version: 2,
        },
        { emoji: '🤝', label: 'no group', version: 3 },
    ];
    const d = toPickerData(
        raw,
        groups,
        [98],
        { 'smileys-emotion': 'Yüz ifadeleri' },
        tones,
        'tr',
    );
    assert.deepEqual(
        d.emojis.map((e) => e.emoji),
        ['👍', '🫨', '🇹🇷'],
    );
    assert.equal(d.locale, 'tr');
    assert.deepEqual(d.categories, [
        { index: 0, label: 'Yüz ifadeleri' },
        { index: 1, label: 'people & body' },
        { index: 9, label: 'flags' },
    ]);
    const thumb = d.emojis[0]!;
    assert.equal(thumb.label, 'Thumbs up');
    assert.equal(thumb.skins?.dark, '👍🏿');
    assert.ok(thumb.tags.includes('like') && thumb.tags.includes('beğen'));
    assert.equal(d.emojis[2]!.countryFlag, true);
    assert.equal(d.emojis[1]!.countryFlag, undefined);
});

test('the bundled dataset converts with Turkish search words', () => {
    const dir = new URL(
        '../../node_modules/emojibase-data/en/',
        import.meta.url,
    );
    const data = JSON.parse(readFileSync(new URL('data.json', dir), 'utf8'));
    const messages = JSON.parse(
        readFileSync(new URL('messages.json', dir), 'utf8'),
    );
    const d = toPickerData(data, messages.groups, [], {}, tones, 'en');
    assert.ok(d.emojis.length > 1500);
    assert.ok(d.emojis.every((e) => e.version <= MAX_EMOJI_VERSION));
    assert.equal(d.categories.length, 9);
    const kalp = d.emojis.filter((e) => e.tags.includes('kalp'));
    assert.ok(kalp.some((e) => e.emoji === '❤️'));
});
