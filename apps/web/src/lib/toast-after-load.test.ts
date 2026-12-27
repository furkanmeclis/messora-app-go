import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { takeKeptToast, toastAfterLoad } from './toast-after-load.ts';

const store = new Map<string, string>();
beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
            removeItem: (k: string) => void store.delete(k),
        },
    });
});
afterEach(() => {
    Reflect.deleteProperty(globalThis, 'sessionStorage');
});

test('a message is shown once after the load', () => {
    toastAfterLoad({ title: 'Invited', description: 'a@example.com' });
    assert.deepEqual(takeKeptToast(), {
        title: 'Invited',
        description: 'a@example.com',
    });
    assert.equal(takeKeptToast(), null);
});

test('nonsense and a browser without storage are no error', () => {
    toastAfterLoad({ title: 'x' });
    store.set([...store.keys()][0]!, '{broken');
    assert.equal(takeKeptToast(), null);
    Reflect.deleteProperty(globalThis, 'sessionStorage');
    toastAfterLoad({ title: 'x' });
    assert.equal(takeKeptToast(), null);
});
