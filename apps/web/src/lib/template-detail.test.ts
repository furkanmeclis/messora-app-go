import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canRebuild, categoryNews, variablesKey } from './template-detail.ts';

test('an announced category comes before one that changed', () => {
    assert.equal(categoryNews({ category: 'UTILITY' }), null);
    assert.equal(
        categoryNews({ category: 'UTILITY', previous_category: 'UTILITY' }),
        null,
    );
    assert.deepEqual(
        categoryNews({
            category: 'UTILITY',
            previous_category: 'MARKETING',
            announced_category: 'MARKETING',
            announced_category_at: '2026-12-30T00:00:00Z',
        }),
        {
            kind: 'announced',
            from: 'UTILITY',
            to: 'MARKETING',
            at: '2026-12-30T00:00:00Z',
            dearer: true,
        },
    );
    assert.deepEqual(
        categoryNews({ category: 'UTILITY', previous_category: 'MARKETING' }),
        { kind: 'changed', from: 'MARKETING', to: 'UTILITY', dearer: false },
    );
});

const body = (text: string) => ({ type: 'BODY', text });

test('only a change of variables changes the key', () => {
    assert.equal(
        variablesKey([body('Hi {{1}}, {{2}}!')]),
        variablesKey([body('{{2}} for you, {{1}}.')]),
    );
    assert.notEqual(
        variablesKey([body('Hi {{1}}')]),
        variablesKey([body('Hi there')]),
    );
    assert.notEqual(
        variablesKey([body('Hi')]),
        variablesKey([{ type: 'HEADER', format: 'IMAGE' }, body('Hi')]),
    );
});

test('a template with unknown parts is not rebuilt', () => {
    const buttons = (b: object) => [
        body('Hi'),
        { type: 'BUTTONS', buttons: [b] },
    ];
    assert.ok(canRebuild([body('Hi')]));
    assert.ok(canRebuild(buttons({ type: 'URL', text: 'x', url: 'u' })));
    assert.ok(!canRebuild(buttons({ type: 'CATALOG', text: 'x' })));
    assert.ok(
        !canRebuild(
            buttons({ type: 'URL', text: 'x', url: 'u', app_deep_link: {} }),
        ),
    );
    assert.ok(!canRebuild([{ type: 'ORDER_STATUS' }]));
    assert.ok(!canRebuild([{ type: 'HEADER', format: 'PRODUCT' }]));
    assert.ok(!canRebuild([]));
});
