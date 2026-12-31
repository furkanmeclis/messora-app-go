import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    afterMessages,
    colleagueDetail,
    forMe,
    unread,
    type ColleagueQuestion,
} from './colleague-questions.ts';

const question = (over: Partial<ColleagueQuestion>): ColleagueQuestion => ({
    id: 'q',
    mine: true,
    asker: { id: 'a', name: 'Ali Örnek' },
    colleague: { id: 'b', name: 'Mehmet Örnek' },
    thread_id: 't',
    question: 'Ne zaman gelir?',
    status: 'waiting',
    answer: '',
    suggested: null,
    customer: null,
    customer_hidden: false,
    reminded: false,
    expires_at: '2027-01-05T14:00:00Z',
    created_at: '2027-01-05T10:00:00Z',
    closed_at: null,
    seen: false,
    ...over,
});

test('what waits for the member, and what they have not read', () => {
    const list = [
        question({ id: '1', mine: false }),
        question({ id: '2' }),
        question({ id: '3', status: 'answered' }),
        question({ id: '4', status: 'expired', seen: true }),
        question({ id: '5', status: 'withdrawn' }),
        question({ id: '6', mine: false, status: 'answered' }),
    ];
    assert.deepEqual(
        forMe(list).map((q) => q.id),
        ['1'],
    );
    assert.deepEqual(
        unread(list).map((q) => q.id),
        ['3'],
    );
});

test('a question stands in the chat where it ended', () => {
    const messages = [
        { id: 'm1', created_at: '2027-01-05T09:59:00Z' },
        { id: 'm2', created_at: '2027-01-05T09:59:30Z' },
        { id: 'm3', created_at: '2027-01-05T11:00:00Z' },
    ];
    const at = afterMessages(
        [
            question({
                id: 'late',
                status: 'answered',
                closed_at: '2027-01-05T12:00:00Z',
            }),
            question({ id: 'waits' }),
            question({ id: 'old', created_at: '2027-01-01T00:00:00Z' }),
        ],
        messages,
    );
    assert.deepEqual(
        [...at].map(([m, qs]) => [m, qs.map((q) => q.id)]),
        [
            ['m1', ['old']],
            ['m2', ['waits']],
            ['m3', ['late']],
        ],
    );
    assert.equal(afterMessages([question({})], []).size, 0);
});

test('two people of one name are told apart', () => {
    assert.equal(
        colleagueDetail({ departments: ['Depo', 'Satış'] }, 'Temsilci'),
        'Temsilci · Depo · Satış',
    );
    assert.equal(colleagueDetail({ departments: [] }, 'Yönetici'), 'Yönetici');
});
