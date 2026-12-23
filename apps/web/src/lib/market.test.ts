import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    AUTOMATION_RECIPES,
    categoryKey,
    facetsOf,
    filterCatalogue,
    foldText,
    initialFacet,
    marketShelfHref,
    itemStatus,
    metaTemplatesOf,
    needsRestore,
} from './market.ts';

const ext = (
    name: string,
    kind: 'content' | 'integration',
    categories: string[],
    o: { installed?: boolean; free?: boolean; summary?: string } = {},
) => ({
    name,
    summary: o.summary ?? '',
    kind,
    categories,
    installed: o.installed ?? false,
    free: o.free ?? true,
});

const list = [
    ext('WooCommerce', 'integration', ['ecommerce'], {
        installed: true,
        summary: 'Sipariş bildirimleri',
    }),
    ext('E-ticaret başlangıç', 'content', ['ecommerce', 'content']),
    ext('Randevu', 'content', ['calendar'], { free: false }),
];

test('foldText ignores case and accents, Turkish i included', () => {
    assert.equal(foldText('SİPARİŞ Işık'), 'siparis isik');
    assert.equal(foldText('Café'), 'cafe');
});

test('filterCatalogue matches every word of the search in name or summary', () => {
    assert.deepEqual(
        filterCatalogue(list, 'siparis', 'all').map((e) => e.name),
        ['WooCommerce'],
    );
    assert.deepEqual(
        filterCatalogue(list, 'baslangic e-ticaret', 'all').map((e) => e.name),
        ['E-ticaret başlangıç'],
    );
    assert.equal(filterCatalogue(list, '', 'all').length, 3);
    assert.equal(filterCatalogue(list, 'nothing', 'all').length, 0);
});

test('filterCatalogue finds a package by its parts', () => {
    const mcp = {
        ...ext('MCP', 'integration', []),
        parts: [{ name: 'MCP: gelen kutusu', summary: '' }],
    };
    assert.equal(filterCatalogue([mcp], 'kutusu', 'all').length, 1);
});

test('filterCatalogue applies the facet', () => {
    const names = (f: Parameters<typeof filterCatalogue>[2]) =>
        filterCatalogue(list, '', f).map((e) => e.name);
    assert.deepEqual(names('installed'), ['WooCommerce']);
    assert.deepEqual(names('free'), ['WooCommerce', 'E-ticaret başlangıç']);
    assert.deepEqual(names('kind:content'), ['E-ticaret başlangıç', 'Randevu']);
    assert.deepEqual(names('cat:ecommerce'), [
        'WooCommerce',
        'E-ticaret başlangıç',
    ]);
});

test('facetsOf lists kinds, then categories by count, without the kind itself', () => {
    assert.deepEqual(facetsOf(list), [
        { facet: 'kind:integration', count: 1 },
        { facet: 'kind:content', count: 2 },
        { facet: 'cat:ecommerce', count: 2 },
        { facet: 'cat:calendar', count: 1 },
    ]);
});

const item = (
    kind: 'automation' | 'template_draft' | 'tag',
    state: 'present' | 'submitted' | 'missing',
    o: { modified?: boolean; active?: boolean } = {},
) => ({
    kind,
    state,
    modified: o.modified ?? false,
    active: o.active ?? false,
});

test('itemStatus puts gone, then edited, then switched on first', () => {
    assert.equal(itemStatus(item('template_draft', 'submitted')), 'submitted');
    assert.equal(itemStatus(item('automation', 'missing')), 'missing');
    assert.equal(
        itemStatus(
            item('automation', 'present', { modified: true, active: true }),
        ),
        'modified',
    );
    assert.equal(
        itemStatus(item('automation', 'present', { active: true })),
        'active',
    );
    assert.equal(itemStatus(item('tag', 'present')), 'present');
});

test('needsRestore keeps deleted or edited automations and drafts only', () => {
    const items = [
        item('automation', 'present'),
        item('automation', 'present', { modified: true }),
        item('template_draft', 'submitted'),
        item('tag', 'missing'),
    ];
    assert.deepEqual(needsRestore(items), [items[1], items[2]]);
});

test('metaTemplatesOf lists each Meta template once', () => {
    const t = {
        id: 'a',
        name: 'woo_order',
        language: 'tr',
        status: 'APPROVED',
    };
    assert.deepEqual(
        metaTemplatesOf([{ meta_templates: [t] }, { meta_templates: [t] }, {}]),
        [t],
    );
});

test('the automations picker opens the Market shelf of the ready automations', () => {
    const href = marketShelfHref(AUTOMATION_RECIPES);
    assert.equal(href, '/market?category=automation-recipes');
    const category = new URL(href, 'https://x.test').searchParams.get(
        'category',
    );
    const facet = initialFacet(category ?? undefined);
    assert.equal(facet, 'cat:automation-recipes');
    const shelf = [
        ...list,
        ext('Welcome new customers', 'content', [AUTOMATION_RECIPES]),
        ext('Answer with AI', 'content', [AUTOMATION_RECIPES]),
    ];
    assert.deepEqual(
        filterCatalogue(shelf, '', facet).map((e) => e.name),
        ['Welcome new customers', 'Answer with AI'],
    );
    assert.equal(
        categoryKey(AUTOMATION_RECIPES),
        'market.categories.automation-recipes',
    );
});

test('initialFacet ignores a missing or malformed category', () => {
    assert.equal(initialFacet(undefined), 'all');
    assert.equal(initialFacet(''), 'all');
    assert.equal(initialFacet('../x'), 'all');
    assert.equal(initialFacet('ecommerce'), 'cat:ecommerce');
});
