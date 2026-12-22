import {
    addRecent,
    APP_TYPES,
    hitActions,
    isSearchable,
    MAX_RECENT,
    normalizeQuery,
    orderGroups,
    parseRecent,
    removeRecent,
    splitHighlights,
    targetForHit,
    targetForPath,
    totalHits,
    webUrl,
    type SearchHit,
} from '@/features/search/search-logic';
import en from '@/i18n/messages/en/search';

const C = '0193a1b2-0000-7000-8000-000000000001';
const V = '0193a1b2-0000-7000-8000-000000000002';

const hit = (h: Partial<SearchHit>): SearchHit => ({
    id: C,
    type: 'contacts',
    title: 'Ayşe',
    url: `/contacts/${C}`,
    highlights: { title: [], subtitle: [] },
    ...h,
});

describe('queries', () => {
    it('normalises and needs two characters', () => {
        expect(normalizeQuery('  ay   şe ')).toBe('ay şe');
        expect(isSearchable('a')).toBe(false);
        expect(isSearchable(' ay ')).toBe(true);
        expect(normalizeQuery('x'.repeat(150))).toHaveLength(100);
    });
});

describe('highlights', () => {
    it('splits plain and matched parts', () => {
        expect(
            splitHighlights('Ayşe Yılmaz', [{ start: 5, length: 3 }]),
        ).toEqual([
            { text: 'Ayşe ', match: false },
            { text: 'Yıl', match: true },
            { text: 'maz', match: false },
        ]);
    });

    it('merges overlapping, unsorted and clamps out-of-range ranges', () => {
        expect(
            splitHighlights('abcdef', [
                { start: 3, length: 10 },
                { start: 0, length: 2 },
                { start: 1, length: 2 },
                { start: -4, length: 1 },
            ]),
        ).toEqual([{ text: 'abcdef', match: true }]);
        expect(
            splitHighlights('abcdef', [
                { start: 4, length: 1 },
                { start: 0, length: 2 },
            ]),
        ).toEqual([
            { text: 'ab', match: true },
            { text: 'cd', match: false },
            { text: 'e', match: true },
            { text: 'f', match: false },
        ]);
        expect(splitHighlights('abc')).toEqual([{ text: 'abc', match: false }]);
    });
});

describe('groups', () => {
    it('drops empty groups and puts the inbox first', () => {
        const groups = orderGroups([
            { type: 'templates', total: 1, hits: [hit({ type: 'templates' })] },
            { type: 'offers', total: 0, hits: [] },
            { type: 'contacts', total: 9, hits: [hit({}), hit({ id: V })] },
            {
                type: 'conversations',
                total: 1,
                hits: [hit({ type: 'conversations' })],
            },
        ]);
        expect(groups.map((g) => g.type)).toEqual([
            'conversations',
            'contacts',
            'templates',
        ]);
        expect(totalHits(groups)).toBe(4);
    });
});

describe('recent searches', () => {
    it('adds on top once, case-insensitively, and keeps the newest', () => {
        let l: string[] = [];
        l = addRecent(l, 'ayşe');
        l = addRecent(l, 'kargo');
        l = addRecent(l, 'AYŞE');
        expect(l).toEqual(['AYŞE', 'kargo']);
        expect(addRecent(l, 'x')).toBe(l);
        for (let i = 0; i < 20; i++) l = addRecent(l, `q${i}`);
        expect(l).toHaveLength(MAX_RECENT);
        expect(l[0]).toBe('q19');
        expect(removeRecent(['ab', 'cd'], 'AB')).toEqual(['cd']);
    });

    it('reads stored lists defensively', () => {
        expect(parseRecent(null)).toEqual([]);
        expect(parseRecent('{bad')).toEqual([]);
        expect(parseRecent(JSON.stringify(['a', 1, '', 'b']))).toEqual([
            'a',
            'b',
        ]);
    });
});

describe('where hits lead', () => {
    it('opens contacts, conversations and messages natively', () => {
        expect(targetForHit(hit({}))).toEqual({
            kind: 'native',
            href: `/contacts/${C}`,
        });
        expect(
            targetForHit(
                hit({ type: 'conversations', id: V, url: `/inbox?c=${V}` }),
            ),
        ).toEqual({ kind: 'native', href: `/inbox/${V}` });
        expect(
            targetForHit(
                hit({
                    type: 'messages',
                    id: 'm1',
                    conversation_id: V,
                    url: '/inbox',
                }),
            ),
        ).toEqual({ kind: 'native', href: `/inbox/${V}` });
    });

    it('opens modules natively and the rest in the web panel', () => {
        expect(
            targetForHit(hit({ type: 'campaigns', url: `/campaigns/${C}` })),
        ).toEqual({ kind: 'native', href: `/campaigns/${C}` });
        expect(targetForPath('/recommendations')).toEqual({
            kind: 'web',
            path: '/recommendations',
        });
        expect(targetForPath('//evil.example.com')).toEqual({
            kind: 'web',
            path: '/',
        });
        expect(webUrl('https://acme.messora.tech/', '/templates?id=1')).toBe(
            'https://acme.messora.tech/templates?id=1',
        );
        expect(webUrl('https://a.b', 'https://evil')).toBe('https://a.b/');
    });

    it('opens groups, segments and tags in the web panel, numbers natively', () => {
        for (const [type, url] of [
            ['groups', `/contacts/groups/${C}`],
            ['segments', `/contacts/segments/${C}`],
            ['tags', `/contacts/tags/${C}`],
        ] as const)
            expect(targetForHit(hit({ type, url }))).toEqual({
                kind: 'web',
                path: url,
            });
        expect(
            targetForHit(
                hit({ type: 'phone_numbers', url: '/settings/phone-numbers' }),
            ),
        ).toEqual({ kind: 'native', href: '/channels' });
        expect(hitActions(hit({ type: 'groups' }))).toEqual([]);
    });

    it('opens extensions and tickets natively, quick replies in the panel', () => {
        const at = (type: SearchHit['type'], url: string) =>
            targetForHit(hit({ type, url }));
        // The ready automations are Market packs, found as extensions.
        expect(at('extensions', '/market/automation-welcome')).toEqual({
            kind: 'native',
            href: '/market/automation-welcome',
        });
        expect(at('extensions', '/market/twenty')).toEqual({
            kind: 'native',
            href: '/market/twenty',
        });
        expect(at('extensions', '/market/../settings')).toEqual({
            kind: 'web',
            path: '/market',
        });
        expect(at('support_tickets', `/support/${C}`)).toEqual({
            kind: 'native',
            href: `/support/${C}`,
        });
        expect(at('quick_replies', `/settings/quick-replies?id=${C}`)).toEqual({
            kind: 'web',
            path: `/settings/quick-replies?id=${C}`,
        });
    });

    it('opens help articles of the Messora website only', () => {
        const at = (url: string) =>
            targetForHit(hit({ type: 'help_articles', url }));
        for (const url of [
            'https://messora.tech/help/campaigns',
            'https://messora.tech/en/help/campaigns',
        ])
            expect(at(url)).toEqual({ kind: 'site', url });
        for (const url of [
            'https://messora.tech.evil.example/help/campaigns',
            'https://messora.tech/en/pricing',
            'http://messora.tech/help/campaigns',
            'javascript:alert(1)',
        ])
            expect(at(url)).toEqual({ kind: 'web', path: '/' });
    });

    it('asks for every kind it can show, and has a name for each', () => {
        expect(APP_TYPES).toEqual(
            expect.arrayContaining([
                'contacts',
                'groups',
                'segments',
                'tags',
                'phone_numbers',
                'quick_replies',
                'extensions',
                'support_tickets',
                'help_articles',
            ]),
        );
        expect(APP_TYPES).not.toContain('webhooks');
        expect(APP_TYPES).not.toContain('automation_presets');
        expect(Object.keys(en.groups).sort()).toEqual([...APP_TYPES].sort());
    });

    it('offers to message a contact (its conversation or a new one)', () => {
        expect(hitActions(hit({}))).toEqual([
            {
                key: 'message',
                target: { kind: 'native', href: `/inbox/new?contact=${C}` },
            },
        ]);
        expect(hitActions(hit({ conversation_id: V }))[0]?.target).toEqual({
            kind: 'native',
            href: `/inbox/${V}`,
        });
        expect(
            hitActions(hit({ type: 'conversations', id: V, contact_id: C })),
        ).toEqual([
            {
                key: 'profile',
                target: { kind: 'native', href: `/contacts/${C}` },
            },
        ]);
        expect(hitActions(hit({ type: 'templates' }))).toEqual([]);
    });
});
