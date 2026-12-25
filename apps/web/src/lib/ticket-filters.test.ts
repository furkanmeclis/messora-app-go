import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    parseTicketFilters,
    ticketQuery,
    ticketsHref,
} from './ticket-filters.ts';

test('filters survive the way to the address and back', () => {
    const f = parseTicketFilters({
        status: 'open',
        priority: 'urgent',
        department: '01a2a4b1-0000-7000-8000-000000000001',
        assignee: 'unassigned',
        overdue: '1',
    });
    const sp = Object.fromEntries(
        new URL(ticketsHref(f), 'http://x').searchParams,
    );
    assert.deepEqual(parseTicketFilters(sp), f);
    assert.equal(ticketQuery(f).get('department_id'), f.department);
    assert.equal(ticketQuery(f).get('overdue'), 'true');
});

test('unknown values are dropped and old "mine" links work', () => {
    const f = parseTicketFilters({
        status: 'nope',
        department: 'x',
        mine: '1',
    });
    assert.deepEqual(f, {
        status: '',
        priority: '',
        department: '',
        assignee: 'me',
        overdue: '',
    });
    assert.equal(ticketsHref(parseTicketFilters({})), '/tickets');
});
