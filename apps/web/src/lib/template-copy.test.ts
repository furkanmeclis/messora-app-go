import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    forgetTemplateCopy,
    readTemplateCopy,
    writeTemplateCopy,
} from './template-copy.ts';

const kept = new Map<string, string>();
const storage = () =>
    ({
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
        removeItem: (k: string) => void kept.delete(k),
    }) as unknown as Storage;
const blocked = () => {
    throw new Error('storage is blocked');
};

test('a refused edit reaches the page of its copy, and only that one', () => {
    assert.equal(writeTemplateCopy('a', { body: 'Hi' }, storage), true);
    assert.deepEqual(readTemplateCopy('a', storage), { body: 'Hi' });
    assert.equal(readTemplateCopy('b', storage), null);
    forgetTemplateCopy(storage);
    assert.equal(readTemplateCopy('a', storage), null);
});

test('a blocked or broken storage is told, not thrown', () => {
    assert.equal(writeTemplateCopy('a', {}, blocked), false);
    assert.equal(readTemplateCopy('a', blocked), null);
    forgetTemplateCopy(blocked);
    kept.set('template-copy', '{');
    assert.equal(readTemplateCopy('a', storage), null);
});
