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
    ai: 'ai',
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
        'department',
        'window',
        'ai',
    ]);
    assert.equal(activeFilters(withoutFilter(all, 'window')).length, 3);
    const none = withoutFilter(all);
    assert.deepEqual(activeFilters(none), []);
    assert.equal(none.assignee, 'me');
    assert.equal(none.q, 'ada');
});

test('waiting shows open conversations only, and a search closed ones too', () => {
    const waiting = parseInboxFilters({ waiting: '1', status: 'closed' });
    assert.equal(waiting.status, 'open');
    assert.equal(inboxFiltersHref(waiting), '/inbox?waiting=1');
    const q = inboxApiQuery(waiting);
    assert.equal(q.get('waiting'), 'true');
    assert.equal(q.get('status'), 'open');
    assert.equal(
        inboxApiQuery(parseInboxFilters({ q: 'ada' })).has('status'),
        false,
    );
});

test('waiting for a person shows open conversations only and has its own button', () => {
    const f = parseInboxFilters({ ai: 'waiting_human', status: 'closed' });
    assert.equal(f.status, 'open');
    assert.equal(inboxFiltersHref(f), '/inbox?ai=waiting_human');
    assert.equal(inboxApiQuery(f).get('ai'), 'waiting_human');
    assert.deepEqual(activeFilters(f), []);
    assert.equal(withoutFilter(f).ai, 'waiting_human');
});

test('only automatic replies narrows the waiting list, and goes with it', () => {
    const f = parseInboxFilters({ waiting: '1', auto: '1' });
    assert.equal(inboxFiltersHref(f), '/inbox?waiting=1&auto=1');
    assert.equal(inboxApiQuery(f).get('auto_replies'), 'true');
    assert.equal(inboxFiltersHref({ ...f, waiting: false }), '/inbox');
    assert.equal(parseInboxFilters({ auto: '1' }).auto, false);
});

test("a colleague's conversations are a filter that can be taken off", () => {
    const theirs = parseInboxFilters({ assignee: DEP });
    assert.equal(inboxApiQuery(theirs).get('assignee'), DEP);
    assert.deepEqual(activeFilters(theirs), ['person']);
    assert.equal(withoutFilter(theirs, 'person').assignee, '');
    assert.equal(withoutFilter(theirs).assignee, '');
});

test('overdue shows open conversations only and goes to the API', () => {
    const f = parseInboxFilters({ overdue: '1', status: 'closed' });
    assert.equal(f.status, 'open');
    assert.equal(inboxFiltersHref(f), '/inbox?overdue=1');
    assert.equal(inboxApiQuery(f).get('overdue'), 'true');
});
