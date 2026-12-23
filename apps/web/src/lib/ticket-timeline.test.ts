import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeOf, ticketTimeline } from './ticket-timeline.ts';
import type { Schemas } from './types';

const event = (
    id: string,
    kind: Schemas['TicketEvent']['kind'],
    minute: number,
    data: Record<string, unknown> = {},
): Schemas['TicketEvent'] => ({
    id,
    kind,
    actor_type: 'user',
    actor: null,
    data,
    created_at: `2026-01-01T10:0${minute}:00Z`,
});
const note = (id: string, minute: number): Schemas['TicketNote'] => ({
    id,
    author: null,
    body: 'x',
    audience: 'company',
    department: null,
    created_at: `2026-01-01T10:0${minute}:00Z`,
});

test('notes replace their event and take their place in time', () => {
    const items = ticketTimeline(
        [
            event('a', 'created', 1),
            event('b', 'note_added', 2, { note_id: 'n1' }),
            event('c', 'note_added', 3, { note_id: 'hidden' }),
            event('d', 'status_changed', 5, { from: 'open', to: 'resolved' }),
        ],
        [note('n2', 4), note('n1', 2)],
    );
    assert.deepEqual(
        items.map((i) => i.id),
        ['a', 'n1', 'c', 'n2', 'd'],
    );
});

test('a change has its two sides, other events none', () => {
    assert.deepEqual(
        changeOf(event('a', 'assignee_changed', 1, { from: null, to: 'u' })),
        { from: null, to: 'u' },
    );
    assert.equal(changeOf(event('a', 'created', 1, { subject: 's' })), null);
    assert.equal(changeOf(event('a', 'message_sent', 1)), null);
});
