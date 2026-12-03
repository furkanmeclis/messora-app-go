import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditAction } from './audit-actions.ts';

const BACKEND = join(import.meta.dirname, '../../../backend/internal');

test('every action the API writes to the audit log has a name', () => {
    const codes = new Set<string>();
    for (const f of readdirSync(BACKEND, { recursive: true }) as string[]) {
        if (!f.endsWith('.go') || f.endsWith('_test.go')) continue;
        const text = readFileSync(join(BACKEND, f), 'utf8');
        // Codes put together at run time ("tenant." + action) are not found.
        for (const m of text.matchAll(/\bAction:\s+"([a-z_.]+[a-z])"/g))
            codes.add(m[1]!);
    }
    assert.ok(codes.size > 150, `only ${codes.size} codes found`);
    const missing = [...codes].filter((c) => !auditAction('en', c)).sort();
    assert.deepEqual(missing, []);
});

test('names follow the language; an unknown code has none', () => {
    assert.equal(auditAction('en', 'user.login'), 'Signed in');
    assert.equal(auditAction('tr', 'user.login'), 'Giriş yapıldı');
    assert.equal(auditAction('tr', 'user.unknown'), undefined);
});
