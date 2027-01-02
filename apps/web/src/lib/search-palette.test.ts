import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SEARCH_TYPES,
    SECTION_ORDER,
    contextActions,
    flatten,
    namedBy,
    isExternal,
    initialState,
    jumpSection,
    matchesQuery,
    parseRecent,
    pushRecent,
    reducer,
    searchQuery,
    splitHighlights,
    type Row,
    type SearchHit,
    type SearchResults,
} from './search-palette.ts';
import { fold } from '../i18n/text.ts';

const results = (q: string): SearchResults => ({
    query: q,
    engine: 'meilisearch',
    groups: [],
    quick_actions: [],
});

test('searchQuery clamps the text, keeps known types and bounds the limit', () => {
    const p = new URLSearchParams(
        searchQuery(
            ` ${'x'.repeat(150)} `,
            ['contacts', 'nope', 'contacts', 'users'],
            99,
        ),
    );
    assert.equal(p.get('q')?.length, 100);
    assert.equal(p.get('types'), 'contacts,users');
    assert.equal(p.get('limit'), '20');
    const d = new URLSearchParams(searchQuery('oğuz', [''], NaN));
    assert.equal(d.get('q'), 'oğuz');
    assert.equal(d.get('types'), null);
    assert.equal(d.get('limit'), '5');
    assert.equal(
        new URLSearchParams(searchQuery('a', [], -3)).get('limit'),
        '1',
    );
});

test('splitHighlights uses UTF-16 offsets and merges overlaps', () => {
    assert.deepEqual(splitHighlights('Oğuz Kaya', [{ start: 0, length: 4 }]), [
        { text: 'Oğuz', match: true },
        { text: ' Kaya', match: false },
    ]);
    // An emoji is two UTF-16 units: the range after it still lines up.
    assert.deepEqual(splitHighlights('😀 Oğuz', [{ start: 3, length: 4 }]), [
        { text: '😀 ', match: false },
        { text: 'Oğuz', match: true },
    ]);
    assert.deepEqual(
        splitHighlights('abcdef', [
            { start: 3, length: 2 },
            { start: 0, length: 2 },
            { start: 1, length: 2 },
            { start: 50, length: 3 },
        ]),
        // 0–3 and 3–5 touch: one span.
        [
            { text: 'abcde', match: true },
            { text: 'f', match: false },
        ],
    );
    assert.deepEqual(splitHighlights('plain'), [
        { text: 'plain', match: false },
    ]);
    assert.deepEqual(splitHighlights('', [{ start: 0, length: 2 }]), []);
});

test('fold and matchesQuery treat Turkish letters as their plain forms', () => {
    assert.equal(fold('IŞIK Ğüzel Çiçek Öykü'), 'isik guzel cicek oyku');
    assert.ok(matchesQuery('kampanya', 'Yeni kampanya'));
    assert.ok(matchesQuery('yeni kamp', 'Yeni kampanya'));
    assert.ok(matchesQuery('ayarlar', 'Ayarlar'));
    assert.ok(matchesQuery('sablon', 'Şablon oluştur'));
    assert.ok(!matchesQuery('otomasyon', 'Yeni kampanya'));
    assert.ok(matchesQuery('   ', 'anything'));
    assert.ok(matchesQuery('new', 'Yeni kampanya', 'New campaign'));
});

const rows: Row[] = [
    { id: 'c1', section: 'contacts', payload: null },
    { id: 'c2', section: 'contacts', payload: null },
    { id: 'm1', section: 'messages', payload: null },
    { id: 'a1', section: 'actions', payload: null },
    { id: 'a2', section: 'actions', payload: null },
];

test('flatten orders sections; jumpSection moves between their first rows', () => {
    const flat = flatten([
        { key: 'pages', rows: [{ id: 'p', section: 'pages', payload: 1 }] },
        {
            key: 'contacts',
            rows: [{ id: 'c', section: 'contacts', payload: 2 }],
        },
        { key: 'recent', rows: [] },
    ]);
    assert.deepEqual(
        flat.map((r) => r.id),
        ['c', 'p'],
    );
    assert.equal(jumpSection(rows, 0, 1), 2);
    assert.equal(jumpSection(rows, 1, 1), 2);
    assert.equal(jumpSection(rows, 2, 1), 3);
    assert.equal(jumpSection(rows, 4, 1), 0); // wraps
    assert.equal(jumpSection(rows, 4, -1), 3); // to its section's start first
    assert.equal(jumpSection(rows, 3, -1), 2);
    assert.equal(jumpSection(rows, 0, -1), 3); // wraps backwards
    assert.equal(jumpSection([], 0, 1), 0);
});

test('namedBy: a page or action that was typed by name', () => {
    assert.equal(namedBy('yeni kampanya', 'Yeni kampanya'), 2);
    assert.equal(namedBy('SABLONLAR', 'Şablonlar'), 2);
    assert.equal(namedBy('şablon', 'Şablonlar'), 1);
    // Too short, or only a part: a person may be meant.
    assert.equal(namedBy('kam', 'Kampanyalar'), 0);
    assert.equal(namedBy('kampanya', 'Yeni kampanya'), 0);
    assert.equal(namedBy('', 'Yeni kampanya'), 0);
});

test('reducer: typing, stale answers, failures and keyboard moves', () => {
    let s = reducer(initialState, { type: 'query', query: 'oğ' });
    assert.equal(s.status, 'loading');
    s = reducer(s, { type: 'request', seq: 1 });
    s = reducer(s, { type: 'query', query: 'oğuz' });
    s = reducer(s, { type: 'request', seq: 2 });
    // The answer to the first request arrives late: ignored.
    const late = reducer(s, {
        type: 'success',
        seq: 1,
        results: results('oğ'),
    });
    assert.equal(late, s);
    s = reducer(s, { type: 'success', seq: 2, results: results('oğuz') });
    assert.equal(s.status, 'done');
    assert.equal(s.results?.query, 'oğuz');

    s = reducer(s, { type: 'move', delta: 1, count: 3 });
    s = reducer(s, { type: 'move', delta: 1, count: 3 });
    assert.equal(s.active, 2);
    s = reducer(s, { type: 'move', delta: 1, count: 3 });
    assert.equal(s.active, 0); // wraps
    s = reducer(s, { type: 'move', delta: -1, count: 3 });
    assert.equal(s.active, 2);
    s = reducer(s, { type: 'jump', dir: 1, rows });
    assert.equal(s.active, 3);

    s = reducer(s, { type: 'openContext', id: 'c1' });
    s = reducer(s, { type: 'moveContext', delta: -1, count: 4 });
    assert.equal(s.contextActive, 3);
    s = reducer(s, { type: 'closeContext' });
    assert.equal(s.context, null);

    s = reducer(s, { type: 'query', query: 'x' });
    s = reducer(s, { type: 'request', seq: 3 });
    assert.equal(reducer(s, { type: 'failure', seq: 2 }), s);
    s = reducer(s, { type: 'failure', seq: 3, rateLimited: true });
    assert.equal(s.status, 'error');
    assert.ok(s.rateLimited);

    // Clearing the query drops the hits but keeps the quick actions.
    s = reducer(
        {
            ...s,
            results: {
                ...results('x'),
                groups: [{ type: 'contacts', total: 1, hits: [] }],
            },
        },
        { type: 'query', query: '' },
    );
    assert.equal(s.status, 'idle');
    assert.deepEqual(s.results?.groups, []);
    assert.equal(reducer(s, { type: 'reset' }).seq, s.seq);
});

test('recent searches: newest first, no duplicates, bounded, robust parsing', () => {
    let list: string[] = [];
    for (const q of [
        'oğuz',
        'kampanya',
        'OGUZ',
        ' x ',
        'a',
        'b1',
        'b2',
        'b3',
        'b4',
    ])
        list = pushRecent(list, q);
    assert.deepEqual(list, ['b4', 'b3', 'b2', 'b1', 'OGUZ', 'kampanya']);
    assert.deepEqual(parseRecent('["a",1,"b"]'), ['a', 'b']);
    assert.deepEqual(parseRecent('{"a":1}'), []);
    assert.deepEqual(parseRecent('not json'), []);
    assert.deepEqual(parseRecent(null), []);
});

test('contextual actions follow the hit type and the permissions', () => {
    const contact: SearchHit = {
        id: '11111111-1111-4111-8111-111111111111',
        type: 'contacts',
        title: 'Oğuz Kaya',
        subtitle: '+905551234567',
        url: '/contacts/11111111-1111-4111-8111-111111111111',
        highlights: { title: [], subtitle: [] },
    };
    const all = contextActions(contact, [
        'conversations.read',
        'campaigns.create',
    ]);
    assert.deepEqual(
        all.map((a) => a.key),
        [
            'open',
            'openConversation',
            'addToCampaign',
            'copyPhone',
            'openNewTab',
        ],
    );
    assert.equal(
        all[1]?.href,
        '/inbox?contact=11111111-1111-4111-8111-111111111111',
    );
    assert.equal(all[2]?.href, `/campaigns/new?contacts=${contact.id}`);
    assert.equal(all[3]?.copy, '+905551234567');
    assert.deepEqual(
        contextActions({ ...contact, subtitle: 'oguz@example.com' }, []).map(
            (a) => a.key,
        ),
        ['open', 'openNewTab'],
    );
    const msg: SearchHit = {
        ...contact,
        type: 'messages',
        url: '/inbox?status=all&c=2',
        contact_id: '3',
    };
    assert.deepEqual(
        contextActions(msg, ['contacts.read']).map((a) => a.href),
        ['/inbox?status=all&c=2', '/contacts/3', '/inbox?status=all&c=2'],
    );
    const draft: SearchHit = {
        ...contact,
        type: 'campaigns',
        status: 'draft',
        url: '/campaigns/9',
        id: '9',
    };
    assert.ok(
        contextActions(draft, ['campaigns.create']).some(
            (a) => a.href === '/campaigns/9/edit',
        ),
    );
    assert.ok(
        !contextActions({ ...draft, status: 'completed' }, [
            'campaigns.create',
        ]).some((a) => a.key === 'edit'),
    );
});

test('groups and segments send a campaign, with the permission only', () => {
    const id = '22222222-2222-4222-8222-222222222222';
    const hit = (type: SearchHit['type'], url: string): SearchHit => ({
        id,
        type,
        title: 'VIP',
        url,
        highlights: { title: [], subtitle: [] },
    });
    const group = hit('groups', `/contacts/groups/${id}`);
    const segment = hit('segments', `/contacts/segments/${id}`);
    assert.deepEqual(
        contextActions(group, ['campaigns.create']).map((a) => [a.key, a.href]),
        [
            ['open', group.url],
            ['sendCampaign', `/campaigns/new?group=${id}`],
            ['openNewTab', group.url],
        ],
    );
    assert.equal(
        contextActions(segment, ['campaigns.create'])[1]?.href,
        `/campaigns/new?segment=${id}`,
    );
    for (const h of [group, segment])
        assert.deepEqual(
            contextActions(h, ['contacts.read', 'segments.read']).map(
                (a) => a.key,
            ),
            ['open', 'openNewTab'],
        );
    assert.deepEqual(
        contextActions(hit('tags', `/contacts/tags/${id}`), [
            'campaigns.create',
        ]).map((a) => a.key),
        ['open', 'openNewTab'],
    );
});

test('a company number is copied, whether it is the title or below it', () => {
    const number: SearchHit = {
        id: '3',
        type: 'phone_numbers',
        title: 'Acme',
        subtitle: '+90 555 010 20 30',
        url: '/settings/phone-numbers',
        highlights: { title: [], subtitle: [] },
    };
    for (const h of [
        number,
        { ...number, title: '+90 555 010 20 30', subtitle: undefined },
    ])
        assert.equal(
            contextActions(h, []).find((a) => a.key === 'copyPhone')?.copy,
            '+90 555 010 20 30',
        );
});

test('every type can be asked for at once and has its own section', () => {
    const asked = new URLSearchParams(searchQuery('a', [...SEARCH_TYPES]))
        .get('types')
        ?.split(',');
    assert.deepEqual(asked, [...SEARCH_TYPES]);
    const sections = SEARCH_TYPES.map((key) => ({
        key,
        rows: [{ id: key, section: key, payload: null }],
    }));
    assert.deepEqual(
        flatten(sections)
            .map((r) => r.id)
            .sort(),
        [...SEARCH_TYPES].sort(),
    );
    // Typing a command or a page and pressing Enter must not open something
    // Messora offers: the company's records come first, these last.
    assert.deepEqual(SECTION_ORDER.slice(-5), [
        'pages',
        'settings',
        'actions',
        'extensions',
        'help_articles',
    ]);
    for (const k of [
        'groups',
        'segments',
        'tags',
        'phone_numbers',
        'quick_replies',
        'extensions',
        'support_tickets',
        'help_articles',
    ])
        assert.ok((SEARCH_TYPES as readonly string[]).includes(k), k);
    // The ready automations are Market packs, found under extensions.
    assert.ok(
        !(SEARCH_TYPES as readonly string[]).includes('automation_presets'),
    );
});

test('a help article always opens in a new tab, a panel page does not', () => {
    const article: SearchHit = {
        id: '4',
        type: 'help_articles',
        title: 'API keys',
        url: 'https://messora.tech/en/help/api-keys-and-webhooks',
        highlights: { title: [], subtitle: [] },
    };
    assert.deepEqual(contextActions(article, []), [
        { key: 'openNewTab', href: article.url, newTab: true },
    ]);
    assert.ok(isExternal(article.url));
    for (const url of ['/market/twenty', '//evil.example', 'javascript:x'])
        assert.ok(!isExternal(url), url);
    assert.deepEqual(
        contextActions(
            { ...article, type: 'extensions', url: '/market/twenty' },
            [],
        ).map((a) => a.key),
        ['open', 'openNewTab'],
    );
});

test('Ora’s settings are still found by the general word for AI', async () => {
    const word = {
        tr: 'yapay zeka',
        en: 'ai',
        de: 'ki',
        fr: 'ia',
        it: 'ia',
        es: 'ia',
    };
    for (const [locale, q] of Object.entries(word)) {
        const search = (await import(`../i18n/messages/${locale}/search.ts`))
            .default;
        const nav = (await import(`../i18n/messages/${locale}/settings-nav.ts`))
            .default;
        for (const id of ['ai-settings', 'ai-usage'])
            for (const words of [q, 'ora'])
                assert.ok(
                    matchesQuery(
                        words,
                        nav.items[id],
                        search.keywords.settingsPages[id],
                    ),
                    `${locale}: ${words} → ${id}`,
                );
    }
});

test('data requests and referrals are found by the words people use', async () => {
    for (const locale of ['tr', 'en', 'de', 'es', 'fr', 'it']) {
        const search = (await import(`../i18n/messages/${locale}/search.ts`))
            .default;
        const nav = (await import(`../i18n/messages/${locale}/settings-nav.ts`))
            .default;
        for (const id of ['privacy', 'referrals'] as const) {
            const words = search.keywords.settingsPages?.[id];
            assert.ok(words, `${locale}: no words for ${id}`);
            // A word of the list that the label lacks finds the page only
            // through the list.
            const label: string = nav.items[id];
            const extra = (words as string)
                .split(/\s+/)
                .find((w) => !matchesQuery(w, label));
            assert.ok(extra, `${locale}: every word of ${id} is in its label`);
            assert.ok(matchesQuery(extra, label, words), `${locale}: ${extra}`);
        }
    }
    const tr = (await import('../i18n/messages/tr/search.ts')).default;
    const trNav = (await import('../i18n/messages/tr/settings-nav.ts')).default;
    const finds = (q: string, id: 'privacy' | 'referrals') =>
        matchesQuery(q, trNav.items[id], tr.keywords.settingsPages[id]);
    for (const q of [
        'kvkk',
        'veri talebi',
        'dışa aktar',
        'anonimleştir',
        'verilerimi sil',
    ])
        assert.ok(finds(q, 'privacy'), q);
    for (const q of ['referans', 'davet kodu', 'tavsiye', 'odul'])
        assert.ok(finds(q, 'referrals'), q);
    assert.ok(!finds('kvkk', 'referrals'));
});
