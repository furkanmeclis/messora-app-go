import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Every permission area (the part of a key before the first dot) has a name
 * in every language: the role cards (settings/team) show it, and a missing
 * one shows as "users.areas.x". The permissions live in the migrations.
 */

const MIGRATIONS = new URL('../../../backend/migrations/', import.meta.url);
const MESSAGES = new URL('../i18n/messages/', import.meta.url);

function areas(): string[] {
    const found = new Set<string>();
    for (const f of readdirSync(MIGRATIONS)) {
        if (!f.endsWith('.sql')) continue;
        const sql = readFileSync(new URL(f, MIGRATIONS), 'utf8');
        for (const insert of sql.matchAll(
            /INSERT INTO permissions\b[\s\S]*?;/g,
        ))
            // ('departments.manage', 'departments', '…')
            for (const m of insert[0].matchAll(
                /\(\s*'([a-z_]+)\.[a-z_.]+',\s*'[a-z_]+',/g,
            ))
                found.add(m[1]!);
    }
    return [...found].sort();
}

function labelled(lang: string): Set<string> {
    const src = readFileSync(new URL(`${lang}/users.ts`, MESSAGES), 'utf8');
    const block = /^ {4}areas: \{\n([\s\S]*?)^ {4}\},/m.exec(src);
    assert.ok(block, `${lang}/users.ts has no areas`);
    return new Set(
        [...block[1]!.matchAll(/^ {8}([a-z_]+):/gm)].map((m) => m[1]!),
    );
}

test('every permission area has a name in every language', () => {
    const all = areas();
    assert.ok(all.includes('departments') && all.length > 20, all.join(', '));
    const langs = readdirSync(MESSAGES, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name);
    assert.ok(langs.length >= 6);
    for (const lang of langs) {
        const names = labelled(lang);
        assert.deepEqual(
            all.filter((a) => !names.has(a)),
            [],
            `areas without a name in ${lang}/users.ts`,
        );
    }
});
