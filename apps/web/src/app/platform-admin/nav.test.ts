import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
    ACCOUNT_ITEM,
    activeItem,
    goTargets,
    NAV,
    SETTINGS_ITEM,
    SETTINGS_NAV,
} from './(console)/nav.ts';
import { ADMIN_REDIRECTS, adminRedirect } from './redirects.ts';

const CONSOLE = join(import.meta.dirname, '(console)');
const ALL = { techProvider: true };

/** Every route of the admin console: folders holding a page.tsx. */
function routes(dir = CONSOLE, prefix = ''): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (!statSync(path).isDirectory()) continue;
        out.push(...routes(path, `${prefix}/${name}`));
    }
    if (readdirSync(dir).includes('page.tsx')) out.push(prefix || '/');
    return out;
}

const navHrefs = NAV.flatMap((g) => g.items.map((i) => i.href));
const tabHrefs = NAV.flatMap((g) =>
    g.items.flatMap((i) => (i.pages ?? []).map((p) => p.href)),
);
const settingsHrefs = SETTINGS_NAV.flatMap((g) => g.items.map((i) => i.href));

/** Detail pages and drill-downs reached from their list. */
const DETAIL = [/\/\[(id|key)\]$/, /^\/google\/search\/(query|url)$/];

test('every route is reachable from the navigation', () => {
    const reachable = new Set([
        ...navHrefs,
        ...tabHrefs,
        ...settingsHrefs,
        SETTINGS_ITEM.href,
        ACCOUNT_ITEM.href,
    ]);
    const lost = routes().filter(
        (r) => !reachable.has(r) && !DETAIL.some((d) => d.test(r)),
    );
    assert.deepEqual(lost, []);
});

test('every nav address and tab has a page', () => {
    const all = new Set(routes());
    const missing = [...navHrefs, ...tabHrefs, ...settingsHrefs].filter(
        (h) => !all.has(h),
    );
    assert.deepEqual(missing, []);
});

test('no address is listed twice', () => {
    // An item's own address is also its first tab.
    const own = new Set(
        NAV.flatMap((g) => g.items.filter((i) => i.pages).map((i) => i.href)),
    );
    const hrefs = [
        ...navHrefs,
        ...tabHrefs.filter((h) => !own.has(h)),
        ...settingsHrefs,
    ];
    assert.deepEqual(
        hrefs.filter((h, i) => hrefs.indexOf(h) !== i),
        [],
    );
});

test('the seven sections in order', () => {
    assert.deepEqual(
        NAV.map((g) => g.id),
        [
            'today',
            'customers',
            'support',
            'revenue',
            'growth',
            'product',
            'health',
        ],
    );
});

test('an item with tabs lists itself as the first tab', () => {
    for (const g of NAV)
        for (const i of g.items)
            if (i.pages) {
                assert.ok(i.pages.length >= 2, i.href);
                assert.equal(i.pages[0]!.href, i.href);
            }
});

test('G keys are unique', () => {
    const keys = goTargets(ALL).map((t) => t.goKey);
    assert.deepEqual(
        keys.filter((k, i) => keys.indexOf(k) !== i),
        [],
    );
});

test('G keys keep their letters', () => {
    const got = Object.fromEntries(
        goTargets(ALL).map((t) => [t.goKey, t.href]),
    );
    assert.deepEqual(got, {
        o: '/',
        t: '/tenants',
        u: '/users',
        r: '/plan-requests',
        k: '/tickets',
        b: '/billing',
        y: '/payments',
        p: '/plans',
        h: '/system',
        e: '/errors',
        j: '/failed-jobs',
        a: '/audit',
        s: '/settings',
    });
});

test('a tab outside its item address still finds the item and the tab', () => {
    const card = activeItem('/card-payments', ALL);
    assert.equal(card?.item.href, '/payments');
    assert.equal(card?.tab?.href, '/card-payments');
    assert.equal(card?.group, 'platform.nav.sections.revenue');

    const mobile = activeItem('/mobile/errors/42', ALL);
    assert.equal(mobile?.item.href, '/errors');
    assert.equal(mobile?.tab?.href, '/mobile/errors');

    const report = activeItem('/providers/report/7', ALL);
    assert.equal(report?.item.href, '/providers');
    assert.equal(report?.tab?.href, '/providers/report');

    // The providers come first; their applications are the second tab.
    assert.equal(activeItem('/providers', ALL)?.tab?.href, '/providers');
    assert.equal(
        activeItem('/providers/applications', ALL)?.tab?.href,
        '/providers/applications',
    );

    const own = activeItem('/payments', ALL);
    assert.equal(own?.item.href, '/payments');
    assert.equal(own?.tab?.href, '/payments');

    assert.equal(activeItem('/tickets/3', ALL)?.tab, undefined);
    assert.equal(
        activeItem('/settings/exchange-rate', ALL)?.item.href,
        '/settings/exchange-rate',
    );
    assert.equal(activeItem('/settings', ALL)?.item.href, '/settings');
    assert.equal(activeItem('/', ALL)?.item.href, '/');
});

test('an item shown only with a capability is hidden without it', () => {
    assert.equal(
        activeItem('/onboardings', { techProvider: false }),
        undefined,
    );
    assert.equal(activeItem('/onboardings', ALL)?.item.href, '/onboardings');
});

test('the old addresses: fourteen, each to a page', () => {
    assert.equal(Object.keys(ADMIN_REDIRECTS).length, 14);
    const all = new Set(routes());
    for (const [from, to] of Object.entries(ADMIN_REDIRECTS)) {
        assert.equal(adminRedirect(from), to);
        assert.ok(all.has(to), `${from} → ${to} has no page`);
        assert.ok(!all.has(from), `${from} still has a page`);
    }
});

test('a redirect keeps the query (as the proxy applies it)', () => {
    const url = new URL('https://admin.example.com/support?status=active');
    const to = adminRedirect(url.pathname);
    assert.ok(to);
    url.pathname = to;
    assert.equal(url.pathname + url.search, '/support-access?status=active');
});

test('only exact old addresses redirect', () => {
    assert.equal(adminRedirect('/paytr/callbacks'), null);
    assert.equal(adminRedirect('/support/x'), null);
    assert.equal(adminRedirect('/settings/notifications'), null);
    assert.equal(adminRedirect('/settings/email/x'), null);
    assert.equal(adminRedirect('/unknown'), null);
});

test('no redirect lands on another redirect', () => {
    for (const to of Object.values(ADMIN_REDIRECTS))
        assert.equal(adminRedirect(to), null, to);
});

test('the İYS settings page is in the admin settings navigation', () => {
    assert.ok(settingsHrefs.includes('/settings/iys'));
});

test('the answer reviews are in the admin settings navigation', () => {
    assert.ok(settingsHrefs.includes('/settings/answer-reviews'));
});

test('one settings page for every way of notifying, one for brand and legal', () => {
    for (const from of ['email', 'web-push', 'mobile-push'])
        assert.equal(
            adminRedirect(`/settings/${from}`),
            '/settings/notifications',
        );
    assert.equal(adminRedirect('/settings/legal'), '/settings/branding');
    assert.deepEqual(
        SETTINGS_NAV.find((g) => g.id === 'website')?.items.map((i) => i.href),
        ['/settings/branding', '/settings/google'],
    );
});
