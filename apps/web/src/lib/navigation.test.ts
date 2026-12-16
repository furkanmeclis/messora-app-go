import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV, activeNav, forSidebar, visibleNav } from './navigation.ts';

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
    assert.ok(manager.includes('market'));
    const by = (id: string) => NAV.find((i) => i.id === id)!;
    assert.equal(by('notification-feed').href, '/notifications');
    assert.equal(by('automation-presets').href, '/automations/presets');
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
