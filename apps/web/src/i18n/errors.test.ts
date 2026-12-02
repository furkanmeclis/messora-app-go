import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import errors from './messages/tr/errors.ts';

/** Codes only the mobile app's own endpoints answer with. */
const NOT_IN_THE_PANEL = [
    'MOBILE_NOT_AVAILABLE',
    'MOBILE_SESSION_REQUIRED',
    'REFRESH_INVALID',
];

test('every error code of the API has a translation', () => {
    const root = join(import.meta.dirname, '../../../backend/internal');
    const codes = new Set<string>();
    for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
        if (!f.endsWith('.go') || f.endsWith('_test.go')) continue;
        const src = readFileSync(join(root, f), 'utf8');
        for (const m of src.matchAll(
            /apperr\.(?:Unauthorized|Forbidden|Conflict|RateLimited|PaymentRequired|Unavailable)\(\s*"([A-Z0-9_]+)"/g,
        )) {
            codes.add(m[1]!);
        }
    }
    assert.ok(codes.size > 50);
    const missing = [...codes]
        .filter((c) => !(c in errors) && !NOT_IN_THE_PANEL.includes(c))
        .sort();
    assert.deepEqual(missing, []);
});
