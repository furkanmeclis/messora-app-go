import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findThreads, groupThreads, threadTime } from './assistant-threads.ts';
import { prefsFor } from './format.ts';

const prefs = prefsFor('Europe/Istanbul', 'tr');
const now = new Date('2027-01-02T09:00:00Z');
const chat = (title: string, last: string | null, updated = last ?? '') => ({
    title,
    last_message_at: last,
    updated_at: updated,
});

test('chats stand under the day of the member, newest first', () => {
    const groups = groupThreads(
        [
            // Renamed today, but last written in December.
            chat('old', '2026-12-28T10:00:00Z', '2027-01-02T08:00:00Z'),
            // 22:30 UTC on the 1st is 01:30 on the 2nd in Istanbul.
            chat('night', '2027-01-01T22:30:00Z'),
            chat('noon', '2027-01-01T09:00:00Z'),
            chat('now', '2027-01-02T08:30:00Z'),
            chat('empty', null, '2027-01-02T08:59:00Z'),
        ],
        prefs,
        now,
    );
    assert.deepEqual(
        groups.map((g) => [g.key, g.threads.map((t) => t.title)]),
        [
            ['today', ['empty', 'now', 'night']],
            ['yesterday', ['noon']],
            ['earlier', ['old']],
        ],
    );
    assert.deepEqual(groupThreads([], prefs, now), []);
});

test('a time for the last two days, a date before', () => {
    assert.equal(threadTime('2027-01-02T08:30:00Z', prefs, now), '11:30');
    assert.equal(threadTime('2027-01-01T09:00:00Z', prefs, now), '12:00');
    assert.equal(threadTime('2026-12-28T10:00:00Z', prefs, now), '28 Ara');
});

test('the search knows Turkish letters and takes words in any order', () => {
    const all = [chat('İade soruları', ''), chat('Kargo', '')];
    assert.deepEqual(findThreads(all, 'soru iade', 'tr-TR'), [all[0]]);
    assert.deepEqual(findThreads(all, '  ', 'tr-TR'), all);
    assert.deepEqual(findThreads(all, 'fatura', 'tr-TR'), []);
});
