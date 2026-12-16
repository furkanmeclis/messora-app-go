import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paletteSettings } from './settings-nav.ts';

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
