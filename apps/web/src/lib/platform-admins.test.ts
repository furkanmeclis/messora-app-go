import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    codeInput,
    isReason,
    isTotpCode,
    newAdminProblem,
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

test('a reason has three to five hundred characters', () => {
    assert.equal(isReason('  ab '), false);
    assert.equal(isReason('yeni'), true);
    assert.equal(isReason('x'.repeat(500)), true);
    assert.equal(isReason('x'.repeat(501)), false);
});

test('who can become an admin is known before the code is asked for', () => {
    const user = {
        email: 'Ari@Example.com',
        status: 'active' as const,
        is_platform_admin: false,
    };
    assert.equal(newAdminProblem(' ari@example.com ', [user]), null);
    // The search also finds longer addresses that contain this one.
    assert.equal(
        newAdminProblem('i@example.com', [user]),
        'PLATFORM_ADMIN_NO_ACCOUNT',
    );
    assert.equal(
        newAdminProblem('ari@example.com', [
            { ...user, is_platform_admin: true },
        ]),
        'PLATFORM_ADMIN_EXISTS',
    );
    assert.equal(
        newAdminProblem('ari@example.com', [{ ...user, status: 'disabled' }]),
        'PLATFORM_ADMIN_ACCOUNT_DISABLED',
    );
});
