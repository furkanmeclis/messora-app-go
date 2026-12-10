import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    codeInput,
    isTotpCode,
    removeBlock,
    type AdminRow,
} from './platform-admins.ts';

const me: AdminRow = { id: 'a', status: 'active', is_self: true };
const other: AdminRow = { id: 'b', status: 'active', is_self: false };
const off: AdminRow = { id: 'c', status: 'disabled', is_self: false };

test('nobody removes themselves', () => {
    assert.equal(removeBlock(me, [me, other]), 'self');
    assert.equal(removeBlock(me, [me]), 'self');
});

test('another admin can go while one active admin stays', () => {
    assert.equal(removeBlock(other, [me, other]), null);
    assert.equal(removeBlock(off, [me, off]), null);
});

test('the last active admin stays', () => {
    // The signed-in admin is disabled elsewhere meanwhile: the list says
    // other is the only active one left.
    const meOff: AdminRow = { ...me, status: 'disabled' };
    assert.equal(removeBlock(other, [meOff, other]), 'last');
    // A disabled admin never counts as the last one.
    assert.equal(removeBlock(off, [off]), null);
});

test('confirmation codes are six digits', () => {
    assert.equal(isTotpCode('123456'), true);
    assert.equal(isTotpCode('12345'), false);
    assert.equal(isTotpCode('12345a'), false);
    assert.equal(codeInput(' 12-34 56 78'), '123456');
});
