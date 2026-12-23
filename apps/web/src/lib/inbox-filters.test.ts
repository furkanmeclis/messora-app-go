import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    activeFilters,
    inboxApiQuery,
    inboxFiltersHref,
    inboxParams,
    parseInboxFilters,
    withoutFilter,
} from './inbox-filters.ts';

const DEP = '01a2a4b1-83e4-73c3-b5d6-8fc4f98d4ef9';
const all = parseInboxFilters({
    status: 'closed',
    assignee: 'me',
    unread: '1',
    ai: 'waiting_human',
    window: 'closing',
    department: DEP,
    q: ' ada ',
});

test('every filter survives the address, so the next page keeps it', () => {
    assert.deepEqual(
        parseInboxFilters(Object.fromEntries(inboxParams(all))),
        all,
    );
    const q = inboxApiQuery(all);
    assert.equal(q.get('department_id'), DEP);
    assert.equal(q.get('unread'), 'true');
    assert.equal(q.get('q'), 'ada');
});

test('defaults leave the address clean and unknown values are dropped', () => {
    const f = parseInboxFilters({ status: 'x', ai: 'y', department: '1' });
    assert.equal(inboxFiltersHref(f), '/inbox');
    assert.equal(inboxApiQuery(f).get('status'), 'open');
    assert.equal(
        inboxApiQuery(parseInboxFilters({ status: 'all' })).has('status'),
        false,
    );
});

test('clearing keeps the view and the search', () => {
    assert.deepEqual(activeFilters(all), [
        'status',
        'unread',
        'department',
        'window',
        'ai',
    ]);
    assert.equal(activeFilters(withoutFilter(all, 'window')).length, 4);
    const none = withoutFilter(all);
    assert.deepEqual(activeFilters(none), []);
    assert.equal(none.assignee, 'me');
    assert.equal(none.q, 'ada');
});
