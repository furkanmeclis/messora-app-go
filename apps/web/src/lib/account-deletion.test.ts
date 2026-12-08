import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    choicesReady,
    deletedWorkspaces,
    initialChoices,
    recentlyCancelled,
    requestChoices,
    type WorkspaceOption,
} from './account-deletion.ts';

const shared: WorkspaceOption = {
    tenant: { id: 't1', name: 'Shared', slug: 'shared' },
    role: 'owner',
    sole_owner: false,
    actions: ['leave'],
    candidates: [],
};
const team: WorkspaceOption = {
    tenant: { id: 't2', name: 'Team', slug: 'team' },
    role: 'owner',
    sole_owner: true,
    actions: ['transfer', 'delete'],
    candidates: [{ id: 'u2', name: 'Ada', email: 'ada@example.com' }],
};
const solo: WorkspaceOption = {
    tenant: { id: 't3', name: 'Solo', slug: 'solo' },
    role: 'owner',
    sole_owner: true,
    actions: ['delete'],
    candidates: [],
};
const all = [shared, team, solo];

test('the first allowed action is the default', () => {
    const c = initialChoices(all);
    assert.equal(c.t1!.action, 'leave');
    assert.equal(c.t2!.action, 'transfer');
    assert.equal(c.t3!.action, 'delete');
});

test('a transfer needs one of the candidates', () => {
    const c = initialChoices(all);
    assert.equal(choicesReady(all, c), false);
    c.t2!.newOwnerId = 'stranger';
    assert.equal(choicesReady(all, c), false);
    c.t2!.newOwnerId = 'u2';
    assert.equal(choicesReady(all, c), true);
    c.t3 = { action: 'transfer', newOwnerId: 'u2' };
    assert.equal(choicesReady(all, c), false, 'not an allowed action');
});

test('only solely owned workspaces are sent', () => {
    const c = initialChoices(all);
    c.t2!.newOwnerId = 'u2';
    assert.deepEqual(requestChoices(all, c), [
        { tenant_id: 't2', action: 'transfer', new_owner_id: 'u2' },
        { tenant_id: 't3', action: 'delete' },
    ]);
    c.t2 = { action: 'delete', newOwnerId: 'u2' };
    assert.deepEqual(requestChoices(all, c)[0], {
        tenant_id: 't2',
        action: 'delete',
    });
    assert.deepEqual(deletedWorkspaces(all, c), ['Team', 'Solo']);
});

test('a deletion cancelled by signing in is shown for a week', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const d = {
        status: 'cancelled',
        cancelled_by: 'signed_in',
        cancelled_at: '2026-12-07T12:00:00Z',
    };
    assert.equal(recentlyCancelled(d, now), true);
    assert.equal(
        recentlyCancelled({ ...d, cancelled_at: '2026-11-20T12:00:00Z' }, now),
        false,
    );
    assert.equal(
        recentlyCancelled({ ...d, cancelled_by: 'admin' }, now),
        false,
    );
    assert.equal(recentlyCancelled({ ...d, status: 'scheduled' }, now), false);
    assert.equal(recentlyCancelled(null, now), false);
});
