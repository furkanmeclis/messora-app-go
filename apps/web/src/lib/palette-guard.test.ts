import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV, visibleNav } from './navigation.ts';
import { SETTINGS_ITEMS, paletteSettings } from './settings-nav.ts';

// Guard: a new panel page must be reachable from the command palette.
// The palette lists NAV (visibleNav) and the settings pages
// (paletteSettings). A page that is neither goes in PALETTE_EXCLUDED with a
// reason. New module checklist: docs/MCP.md "Adding a module".

/** Panel routes the palette does not list, each with the reason. */
const PALETTE_EXCLUDED: Record<string, string> = {
    '/settings/billing/payment-failed':
        'Return page of the card payment, not a destination.',
    '/settings/billing/payment-success':
        'Return page of the card payment, not a destination.',
    '/no-access': 'Says why a page did not open, not a destination.',
    '/settings/referrals':
        'Exists only while the invite programme runs; the settings menu checks.',
    '/departments/setup':
        'One-time wizard, opened from the departments page and the Market.',
};

const PANEL = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    'app',
    '(panel)',
);

function routes(dir = PANEL, prefix = ''): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (!statSync(full).isDirectory()) continue;
        // Dynamic pages are reached from their list, never listed.
        if (name.startsWith('[')) continue;
        const route = `${prefix}/${name}`;
        try {
            statSync(join(full, 'page.tsx'));
            out.push(route);
        } catch {
            // a folder without a page of its own
        }
        out.push(...routes(full, route));
    }
    return out;
}

const navHrefs = NAV.map((i) => i.href);
const settingsHrefs = SETTINGS_ITEMS.filter((i) => !i.notInPalette).map(
    (i) => i.href,
);
const allFeatures = [
    ...new Set(
        NAV.map((i) => i.feature).filter(
            (f): f is NonNullable<typeof f> => !!f,
        ),
    ),
];
const allPerms = (xs: { permission?: string }[]) =>
    xs.map((i) => i.permission).filter((p): p is string => !!p);

test('every NAV item is in the palette with its permission and feature, and not without', () => {
    const shown = visibleNav(allPerms(NAV), false, allFeatures).map(
        (i) => i.id,
    );
    for (const i of NAV) {
        assert.ok(shown.includes(i.id), `${i.id} is not reachable`);
        if (i.permission) {
            const others = allPerms(NAV).filter((p) => p !== i.permission);
            assert.ok(
                !visibleNav(others, false, allFeatures).some(
                    (x) => x.id === i.id,
                ),
                `${i.id} shows without ${i.permission}`,
            );
        }
        if (i.feature)
            assert.ok(
                !visibleNav(allPerms(NAV), false, []).some(
                    (x) => x.id === i.id,
                ),
                `${i.id} shows without the ${i.feature} feature`,
            );
    }
});

test('every settings page is in the palette with its permission, and not without', () => {
    const perms = allPerms(SETTINGS_ITEMS);
    const hrefs = paletteSettings(perms)
        .map((i) => i.href)
        .sort();
    assert.deepEqual(hrefs, settingsHrefs.slice().sort());
    for (const i of SETTINGS_ITEMS.filter(
        (x) => !x.notInPalette && x.permission,
    ))
        assert.ok(
            !paletteSettings(perms.filter((p) => p !== i.permission)).some(
                (x) => x.href === i.href,
            ),
            `${i.href} shows without ${i.permission}`,
        );
});

test('every panel page is in the palette or excluded with a reason', () => {
    // Sections whose sub-pages are lists, details and flows reached from
    // their main page. account, system and settings are grab-bags: every
    // page there must be listed itself.
    const STRICT = new Set(['settings', 'account', 'system']);
    const sections = new Set(
        navHrefs.map((h) => h.split('/')[1]).filter((s) => s && !STRICT.has(s)),
    );
    const missing = routes().filter((r) => {
        if (r in PALETTE_EXCLUDED) return false;
        if (navHrefs.includes(r) || settingsHrefs.includes(r)) return false;
        const [, first] = r.split('/');
        // Sub-pages of a section the palette lists (contacts/groups, ...).
        return !sections.has(first);
    });
    assert.deepEqual(
        missing,
        [],
        'add the page to NAV or SETTINGS_ITEMS, or to PALETTE_EXCLUDED with a reason',
    );
});

test('palette exclusions have a reason and name a real page', () => {
    const all = routes();
    for (const [route, reason] of Object.entries(PALETTE_EXCLUDED)) {
        assert.ok(reason.trim().length >= 10, `${route}: reason`);
        assert.ok(all.includes(route), `${route} is not a panel page any more`);
    }
});
