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
    '/settings/billing/payment-failed': 'Return page of the card payment, not a destination.',
    '/settings/billing/payment-success': 'Return page of the card payment, not a destination.',
};

const PANEL = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', '(panel)');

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

const everything = visibleNav(
    NAV.map((i) => i.permission).filter((p): p is string => !!p),
    false,
    ['partner'],
);
const navHrefs = NAV.map((i) => i.href);
const settingsHrefs = SETTINGS_ITEMS.filter((i) => !i.external).map((i) => i.href);

test('every NAV item reaches the palette for a member who may see it', () => {
    assert.deepEqual(
        everything.map((i) => i.id).sort(),
        NAV.map((i) => i.id).sort(),
    );
});

test('every settings page reaches the palette for a member who may see it', () => {
    const perms = SETTINGS_ITEMS.map((i) => i.permission).filter(
        (p): p is string => !!p,
    );
    assert.deepEqual(
        paletteSettings(perms).map((i) => i.href).sort(),
        settingsHrefs.slice().sort(),
    );
});

test('every panel page is in the palette or excluded with a reason', () => {
    const sections = new Set(
        navHrefs.map((h) => h.split('/')[1]).filter((s) => s && s !== 'settings'),
    );
    const missing = routes().filter((r) => {
        if (r in PALETTE_EXCLUDED) return false;
        if (navHrefs.includes(r) || settingsHrefs.includes(r)) return false;
        const [, first] = r.split('/');
        // Sub-pages of a section the palette lists (contacts/groups, ...).
        return first === 'settings' || !sections.has(first);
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
