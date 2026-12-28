import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    findRanges,
    matchTemplate,
    searchWords,
    splitRanges,
} from './template-search.ts';

/** The highlighted pieces of text for a query. */
const hits = (text: string, query: string) =>
    splitRanges(text, findRanges(text, searchWords(query)))
        .filter((p) => p.hit)
        .map((p) => p.text);

test('Turkish letters match either way and highlight the original', () => {
    assert.deepEqual(hits('İSTANBUL ve Istanbul', 'istanbul'), [
        'İSTANBUL',
        'Istanbul',
    ]);
    assert.deepEqual(hits('Işıl ılık ışık', 'ISIK'), ['ışık']);
    assert.deepEqual(hits('Güneş gözlüğü', 'gunes GÖZLUGU'), [
        'Güneş',
        'gözlüğü',
    ]);
    assert.deepEqual(hits('çilek', 'ÇİLEK'), ['çilek']);
});

test('accents typed as own characters and emoji keep their place', () => {
    const decomposed = 'Cafe\u0301 açık';
    assert.deepEqual(hits(decomposed, 'café'), ['Cafe\u0301']);
    assert.deepEqual(hits('🎉🎁 Kış indirimi 👨‍👩‍👧', 'kis'), ['Kış']);
    assert.deepEqual(hits('👍🏽 Tamam', 'tamam'), ['Tamam']);
});

test('formatting marks and variables inside a match', () => {
    assert.deepEqual(hits('*Kış*lık _ürünler_', 'kışlık'), ['Kış*lık']);
    assert.deepEqual(hits('Merhaba {{1}}, hoş geldiniz', '{{1}},'), ['{{1}},']);
    assert.deepEqual(hits('order_update', 'orderup'), ['order_up']);
});

test('several words, overlaps merged, no regular expressions', () => {
    assert.deepEqual(hits('indirim indirimli', 'indirim dirimli'), [
        'indirim',
        'indirimli',
    ]);
    assert.deepEqual(hits('50% (off)', '(off)'), ['(off)']);
    assert.deepEqual(hits('<b>x</b>', '<b>'), ['<b>']);
    assert.deepEqual(hits('anything', '  * '), []);
});

test('the pieces put together are the text', () => {
    const text = '*İyi* günler 🎉 {{1}}, İYİ!';
    const parts = splitRanges(text, findRanges(text, searchWords('iyi 1')));
    assert.equal(parts.map((p) => p.text).join(''), text);
});

const tpl = {
    name: 'order_shipped',
    language: 'tr',
    tags: [{ name: 'Kargo' }],
    components: [
        { type: 'HEADER', format: 'TEXT', text: 'Siparişiniz yolda' },
        { type: 'BODY', text: 'Merhaba {{1}}' },
        { type: 'FOOTER', text: 'Örnek Mağaza' },
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'URL', text: 'Takip et', url: 'https://example.com/t' },
                {
                    type: 'PHONE_NUMBER',
                    text: 'Ara',
                    phone_number: '+905550001122',
                },
            ],
        },
    ],
};

test('a template matches by any of its parts, all words needed', () => {
    const m = (q: string) => matchTemplate(tpl, searchWords(q));
    for (const q of ['order', 'SIPARIS', 'magaza', 'takip', 'kargo', 'tr'])
        assert.deepEqual(m(q), { hidden: [] }, q);
    assert.deepEqual(m('kargo merhaba yolda'), { hidden: [] });
    assert.equal(m('kargo yok'), null);
    assert.deepEqual(m(''), { hidden: [] });
});

test('a match the list does not show says where it is', () => {
    const m = (q: string) => matchTemplate(tpl, searchWords(q));
    assert.deepEqual(m('example.com'), { hidden: ['link'] });
    assert.deepEqual(m('0555999 merhaba'), null);
    assert.deepEqual(m('90555 merhaba'), { hidden: ['phone'] });
    const cards = {
        name: 'x',
        language: 'en',
        components: [
            { type: 'BODY', text: 'New in' },
            {
                type: 'CAROUSEL',
                cards: [{ components: [{ type: 'BODY', text: 'Red shoes' }] }],
            },
        ],
    };
    assert.deepEqual(matchTemplate(cards, ['shoes']), { hidden: ['cards'] });
});
