import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Translate } from '../i18n/translate.ts';
import { lookupText } from './ai-lookup.ts';

const t = ((key: string, p?: Record<string, unknown>) =>
    p ? `${key}(${p.what}, ${p.count})` : key) as unknown as Translate;

test('names the tool and how the lookup ended', () => {
    assert.equal(
        lookupText(t, { tool: 'get_order', status: 'refused', count: 0 }),
        'inbox.ai.activity.lookup.refused(inbox.ai.activity.lookup.tools.get_order, 0)',
    );
});

test('a tool the panel does not know is information', () => {
    assert.equal(
        lookupText(t, { tool: 'search_knowledge', status: 'found', count: 3 }),
        'inbox.ai.activity.lookup.found(inbox.ai.activity.lookup.tools.other, 3)',
    );
});
