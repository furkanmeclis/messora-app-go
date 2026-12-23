import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paletteSettings, settingsNavFor } from './settings-nav.ts';

test('Connected apps is in the palette for a member without permissions', () => {
    const hrefs = paletteSettings([]).map((i) => i.href);
    assert.ok(hrefs.includes('/settings/connected-apps'));
    assert.ok(!hrefs.includes('/settings/team'));
});

test('settings pages need their permission; external links stay out', () => {
    const hrefs = paletteSettings(['users.manage']).map((i) => i.href);
    assert.ok(hrefs.includes('/settings/team'));
    assert.ok(!hrefs.includes('/docs/api'));
});

test('the İYS page shows in the rail only while the extension is installed', () => {
    const me = { permissions: ['iys.read', 'settings.read'] };
    const ids = (installed?: string[]) =>
        settingsNavFor(me, installed).flatMap((g) => g.items.map((i) => i.id));
    assert.ok(!ids().includes('iys'));
    assert.ok(ids(['iys']).includes('iys'));
    assert.ok(
        !settingsNavFor({ permissions: [] }, ['iys'])
            .flatMap((g) => g.items.map((i) => i.id))
            .includes('iys'),
    );
    assert.ok(
        paletteSettings(['iys.read'])
            .map((i) => i.href)
            .includes('/settings/iys'),
    );
});

test('the settings rail and the palette leave out extensions not installed', () => {
    const permissions = ['webhooks.manage', 'api_keys.manage', 'ai.read'];
    const extensions = {
        webhooks: 'not_installed',
        'public-api': 'active',
        'ai-agents': 'not_entitled',
        mcp: 'not_installed',
    };
    const rail = (ext?: Record<string, string>) =>
        settingsNavFor({
            permissions,
            tenant: {
                plan: {
                    features: ['webhooks', 'public_api', 'ai_agents'],
                    extensions: ext,
                },
            },
        })
            .flatMap((g) => g.items)
            .map((i) => i.href);
    const hidden = rail(extensions);
    assert.ok(!hidden.includes('/settings/webhooks'));
    assert.ok(!hidden.includes('/settings/connected-apps'));
    // Installed but not given by the plan: shown (locked).
    assert.ok(hidden.includes('/ai-profiles'));
    assert.ok(hidden.includes('/settings/api-keys'));
    const every = rail();
    assert.ok(every.includes('/settings/webhooks'));
    assert.ok(every.includes('/settings/connected-apps'));
    const palette = paletteSettings(permissions, extensions).map((i) => i.href);
    assert.ok(!palette.includes('/settings/webhooks'));
    assert.ok(palette.includes('/settings/api-keys'));
});
