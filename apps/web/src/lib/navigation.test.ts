import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    NAV,
    activeNav,
    forSidebar,
    sidebarActive,
    visibleNav,
} from './navigation.ts';

const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

test('the partner page is listed only with the permission and the partner feature', () => {
    assert.ok(
        ids(visibleNav(['partner.read'], false, ['partner'])).includes(
            'partner',
        ),
    );
    assert.ok(
        !ids(visibleNav(['partner.read'], false, [])).includes('partner'),
    );
    assert.ok(!ids(visibleNav([], false, ['partner'])).includes('partner'));
});

test('pages of the palette: presets, notification feed, recommendations, market, support', () => {
    const member = ids(visibleNav([], false));
    assert.ok(member.includes('notification-feed'));
    assert.ok(member.includes('recommendations'));
    assert.ok(member.includes('support'));
    assert.ok(!member.includes('automation-presets'));
    assert.ok(!member.includes('market'));
    const manager = ids(
        visibleNav(['automations.read', 'extensions.manage'], false),
    );
    assert.ok(manager.includes('automation-presets'));
    assert.ok(
        !ids(visibleNav(['automations.read'], false)).includes(
            'automation-presets',
        ),
    );
    assert.ok(manager.includes('market'));
    const by = (id: string) => NAV.find((i) => i.id === id)!;
    assert.equal(by('notification-feed').href, '/notifications');
    // The ready automations are the Market's shelf (content packs).
    assert.equal(
        by('automation-presets').href,
        '/market?category=automation-recipes',
    );
    assert.equal(by('market').goKey, 'e');
    assert.equal(by('support').goKey, 'd');
});

test('goKeys are unique', () => {
    const keys = NAV.map((i) => i.goKey).filter(Boolean);
    assert.equal(new Set(keys).size, keys.length);
});

test('palette-only pages do not take the sidebar highlight', () => {
    assert.equal(activeNav('/automations/presets')?.id, 'automations');
    assert.equal(activeNav('/notifications')?.id, undefined);
    assert.equal(activeNav('/market')?.id, 'market');
});

test('palette-only pages are not in the sidebar', () => {
    const sidebar = ids(
        forSidebar(
            visibleNav(['automations.read', 'extensions.manage'], false),
        ),
    );
    for (const id of [
        'automation-presets',
        'recommendations',
        'notification-feed',
    ])
        assert.ok(!sidebar.includes(id), id);
    assert.ok(sidebar.includes('market'));
});

test('while two-factor is pending only the security page is listed', () => {
    assert.deepEqual(ids(visibleNav([], true)), ['security']);
});

test('pages of an extension show only while it is installed', () => {
    const perms = ['webhooks.manage', 'api_keys.manage', 'ai.read'];
    const all = ids(visibleNav(perms, false));
    assert.ok(all.includes('webhooks'));
    const states = {
        webhooks: 'not_installed',
        'public-api': 'active',
        'ai-agents': 'paused',
        'ai-assistant': 'not_entitled',
    };
    const shown = ids(visibleNav(perms, false, [], states));
    assert.ok(!shown.includes('webhooks'));
    assert.ok(shown.includes('api-keys'));
    assert.ok(shown.includes('ai-profiles'));
    // Installed but not given by the plan: shown, locked.
    assert.ok(shown.includes('ai-assistant'));
    assert.ok(shown.includes('overview'));
    const by = (id: string) => NAV.find((i) => i.id === id)!;
    assert.equal(by('webhooks').href, '/settings/webhooks');
    assert.equal(by('webhooks').extension, 'webhooks');
    assert.equal(by('api-keys').extension, 'public-api');
    assert.equal(by('ai-profiles').extension, 'ai-agents');
    assert.equal(by('ai-assistant').extension, 'ai-assistant');
});

test('departments and tickets show once their extensions are installed', () => {
    const perms = ['departments.read', 'tickets.read'];
    const shown = (states: Record<string, string>) =>
        ids(visibleNav(perms, false, [], states)).filter(
            (id) => id === 'departments' || id === 'tickets',
        );
    assert.deepEqual(shown({}), []);
    assert.deepEqual(shown({ departments: 'active' }), ['departments']);
    assert.deepEqual(
        shown({ departments: 'active', 'departments-tickets': 'active' }),
        ['departments', 'tickets'],
    );
});

test('pages that live in Settings leave the sidebar, not the palette', () => {
    const perms = [
        'channels.read',
        'users.manage',
        'api_keys.manage',
        'webhooks.manage',
        'audit.read',
        'settings.read',
    ];
    const all = visibleNav(perms, false);
    const sidebar = ids(forSidebar(all));
    for (const id of [
        'channels',
        'users',
        'api-keys',
        'webhooks',
        'audit',
        'failed-jobs',
    ]) {
        assert.ok(ids(all).includes(id), id);
        assert.ok(!sidebar.includes(id), id);
    }
    assert.equal(sidebar.filter((id) => id === 'settings').length, 1);
    // The page keeps its own icon and name; the sidebar marks Settings.
    assert.equal(activeNav('/settings/webhooks')?.id, 'webhooks');
    assert.equal(sidebarActive('/settings/webhooks'), 'settings');
    assert.equal(sidebarActive('/settings/failed-jobs'), 'settings');
    assert.equal(sidebarActive('/contacts/groups'), 'contacts');
});

test('someone with only a page of Settings still reaches it', () => {
    const items = forSidebar(visibleNav(['webhooks.manage'], false));
    assert.equal(
        items.find((i) => i.id === 'settings')?.href,
        '/settings/webhooks',
    );
    assert.ok(!ids(forSidebar(visibleNav([], false))).includes('settings'));
});

test('the assistant and the AI profiles are one group', () => {
    assert.deepEqual(ids(NAV.filter((i) => i.group === 'ai')), [
        'ai-assistant',
        'ai-profiles',
        'ai-knowledge',
        'answer-reviews',
    ]);
});
