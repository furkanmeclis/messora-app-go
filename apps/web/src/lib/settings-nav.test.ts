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
