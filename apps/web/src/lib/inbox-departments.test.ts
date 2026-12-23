import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldDropRow, type DropMe } from './inbox-departments.ts';

const me: DropMe = { id: 'u1', departments: ['sales'], readAll: false };
const row = { id: 'c1' };

test('a conversation moved to another department leaves the list', () => {
    assert.equal(
        shouldDropRow(
            row,
            {
                conversation_id: 'c1',
                department_id: 'support',
                assignee_id: null,
                routing_state: 'placed',
            },
            me,
        ),
        true,
    );
});

test('assigned to me in another department stays', () => {
    assert.equal(
        shouldDropRow(
            row,
            {
                conversation_id: 'c1',
                department_id: 'support',
                assignee_id: 'u1',
                routing_state: 'placed',
            },
            me,
        ),
        false,
    );
});

test('a pending conversation is dropped unless the user reads all', () => {
    const ev = {
        conversation_id: 'c1',
        department_id: null,
        assignee_id: null,
        routing_state: 'pending',
    };
    assert.equal(shouldDropRow(row, ev, me), true);
    assert.equal(shouldDropRow(row, ev, { ...me, readAll: true }), false);
});

test('read_all keeps every row', () => {
    assert.equal(
        shouldDropRow(
            row,
            {
                conversation_id: 'c1',
                department_id: 'support',
                assignee_id: 'u2',
                routing_state: 'placed',
            },
            { ...me, readAll: true },
        ),
        false,
    );
});

test('a read-only grant keeps the row; other conversations are untouched', () => {
    const ev = {
        conversation_id: 'c1',
        department_id: 'support',
        assignee_id: null,
        routing_state: 'placed',
    };
    assert.equal(shouldDropRow(row, ev, { ...me, grants: ['c1'] }), false);
    assert.equal(shouldDropRow({ id: 'c2' }, ev, me), false);
});

test('without departments, a conversation assigned to someone else leaves', () => {
    const ev = {
        conversation_id: 'c1',
        department_id: null,
        assignee_id: 'u2',
        routing_state: 'none',
    };
    assert.equal(shouldDropRow(row, ev, me), true);
    assert.equal(shouldDropRow(row, { ...ev, assignee_id: null }, me), false);
});
