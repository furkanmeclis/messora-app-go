import {
    excerpt,
    findRanges,
    matchTemplate,
    searchWords,
    splitRanges,
} from '@/features/templates/search';

/** The highlighted pieces of text for a query. */
const hits = (text: string, query: string) =>
    splitRanges(text, findRanges(text, searchWords(query)))
        .filter((p) => p.hit)
        .map((p) => p.text);

const template = (components: unknown[], extra = {}) =>
    ({
        id: 't1',
        account_id: 'a1',
        name: 'order_shipped',
        language: 'tr',
        category: 'UTILITY',
        status: 'APPROVED',
        parameter_format: 'POSITIONAL',
        rejected_reason: 'NONE',
        components,
        ...extra,
    }) as Parameters<typeof matchTemplate>[0];

test('Turkish letters match either way and mark the original', () => {
    expect(hits('İSTANBUL ve Istanbul', 'istanbul')).toEqual([
        'İSTANBUL',
        'Istanbul',
    ]);
    expect(hits('Işıl ılık ışık', 'ISIK')).toEqual(['ışık']);
    expect(hits('Güneş gözlüğü', 'gunes GÖZLUGU')).toEqual([
        'Güneş',
        'gözlüğü',
    ]);
    expect(hits('çilek', 'ÇİLEK')).toEqual(['çilek']);
});

test('accents typed as own characters and emoji keep their place', () => {
    expect(hits('Cafe\u0301 açık', 'café')).toEqual(['Cafe\u0301']);
    expect(hits('🎉🎁 Kış indirimi 👨‍👩‍👧', 'kis')).toEqual(['Kış']);
    expect(hits('👍🏽 Tamam', 'tamam')).toEqual(['Tamam']);
});

test('formatting marks and variables inside a match', () => {
    expect(hits('*Kış*lık _ürünler_', 'kışlık')).toEqual(['Kış*lık']);
    expect(hits('Merhaba {{1}}, hoş geldiniz', '{{1}},')).toEqual(['{{1}},']);
    expect(hits('order_update', 'orderup')).toEqual(['order_up']);
});

test('several words, overlaps merged, no regular expressions', () => {
    expect(hits('indirim indirimli', 'indirim dirimli')).toEqual([
        'indirim',
        'indirimli',
    ]);
    expect(hits('50% (off)', '(off)')).toEqual(['(off)']);
    expect(hits('<b>x</b>', '<b>')).toEqual(['<b>']);
    expect(hits('anything', '  * ')).toEqual([]);
});

test('the pieces put together are the text', () => {
    const text = '*İyi* günler 🎉 {{1}}, İYİ!';
    const parts = splitRanges(text, findRanges(text, searchWords('iyi 1')));
    expect(parts.map((p) => p.text).join('')).toBe(text);
});

const order = template(
    [
        { type: 'HEADER', format: 'TEXT', text: 'Siparişiniz yolda' },
        {
            type: 'BODY',
            text: 'Merhaba {{1}}',
            example: { body_text: [['Deniz']] },
        },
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
                { type: 'QUICK_REPLY', text: 'Tamam' },
                { type: 'QUICK_REPLY', text: 'Sonra' },
            ],
        },
    ],
    { tags: [{ id: 'g1', name: 'Kargo', color: 'amber' }] },
);

test('a template matches by any of its parts, all words needed', () => {
    const m = (q: string) => matchTemplate(order, searchWords(q));
    // The example stands on the card in place of the variable.
    for (const q of ['order', 'SIPARIS', 'deniz', 'takip', 'kargo', 'turkce'])
        expect(m(q)).toEqual({ hidden: [] });
    expect(m('kargo merhaba yolda')).toEqual({ hidden: [] });
    expect(m('kargo yok')).toBeNull();
    expect(m('')).toEqual({ hidden: [] });
});

test('a match the card does not show says where it is', () => {
    const m = (q: string) => matchTemplate(order, searchWords(q));
    expect(m('example.com')).toEqual({ hidden: ['link'] });
    expect(m('magaza sonra')).toEqual({ hidden: ['footer', 'moreButtons'] });
    expect(m('0999 merhaba')).toBeNull();
    expect(m('90555 merhaba')).toEqual({ hidden: ['phone'] });
    const cards = template([
        { type: 'BODY', text: 'New in' },
        {
            type: 'CAROUSEL',
            cards: [{ components: [{ type: 'BODY', text: 'Red shoes' }] }],
        },
    ]);
    expect(matchTemplate(cards, ['shoes'])).toEqual({ hidden: ['cards'] });
});

test('a match far into a long text is brought into view', () => {
    const long = `${'word '.repeat(40)}and the special offer ends today`;
    const cut = excerpt(long, ['special']);
    expect(cut.startsWith('…')).toBe(true);
    expect(cut.indexOf('special')).toBeLessThan(40);
    expect(cut.endsWith('ends today')).toBe(true);
    expect(excerpt('a\n\n\n\nspecial', ['special'])).toBe('…special');
    expect(excerpt('a special', ['special'])).toBe('a special');
    expect(excerpt(long, ['missing'])).toBe(long);
});
