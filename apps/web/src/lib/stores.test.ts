import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Schemas } from './types';
import { lastRead, storeError, storeMoney, webLink } from './stores.ts';

const sync = (over: Partial<Schemas['StoreSync']>): Schemas['StoreSync'] => ({
    resource: 'orders',
    state: 'ok',
    mode: 'changes',
    items: 0,
    skipped: 0,
    run_started_at: null,
    last_success_at: null,
    last_full_at: null,
    next_run_at: '2026-12-22T09:45:00Z',
    error_code: '',
    error_message: '',
    ...over,
});
const store = (
    syncs: Schemas['StoreSync'][],
    connection_error = '',
): Schemas['Store'] => ({
    id: 's',
    extension_key: 'woocommerce',
    connection_id: 'c',
    name: 'Shop',
    url: '',
    currency: 'TRY',
    ai_lookups: true,
    state: 'ok',
    connection_error,
    product_count: 0,
    order_count: 0,
    syncs,
    created_at: '2026-12-20T07:58:00Z',
});

test('amounts are shown exactly, in the store’s currency', () => {
    assert.equal(storeMoney('549.9', 'EUR', 'en'), '€549.90');
    assert.equal(
        storeMoney('12345678901234.56', 'EUR', 'en'),
        '€12,345,678,901,234.56',
    );
    assert.equal(storeMoney('10', '', 'en'), '10.00');
    assert.equal(storeMoney('', 'EUR', 'en'), '');
});

test('the last reading is the latest of all parts', () => {
    assert.equal(lastRead(store([sync({}), sync({})])), null);
    assert.equal(
        lastRead(
            store([
                sync({ last_success_at: '2026-12-22T09:00:00Z' }),
                sync({ last_success_at: '2026-12-22T10:00:00Z' }),
            ]),
        ),
        '2026-12-22T10:00:00Z',
    );
});

test('the connection’s error is told before a run’s', () => {
    const failing = sync({
        state: 'failing',
        error_code: 'unreachable',
        error_message: 'timeout',
    });
    assert.equal(storeError(store([sync({})])), null);
    assert.deepEqual(storeError(store([sync({}), failing])), {
        code: 'unreachable',
        message: 'timeout',
    });
    assert.equal(storeError(store([failing], 'auth'))?.code, 'auth');
});

test('only web links are followed', () => {
    assert.equal(webLink('https://a.example/x'), 'https://a.example/x');
    assert.equal(webLink('javascript:alert(1)'), undefined);
    assert.equal(webLink(''), undefined);
});
