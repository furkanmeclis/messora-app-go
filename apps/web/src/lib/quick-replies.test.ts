import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QuickReply } from './types.ts';
import {
    matchQuickReplies,
    normalizeShortcut,
    renderQuickReply,
    slashQuery,
} from './quick-replies.ts';

const reply = (shortcut: string, body: string): QuickReply => ({
    id: shortcut,
    shortcut,
    title: shortcut,
    body,
    media_asset_id: null,
    created_by: null,
    created_at: '2026-12-13T10:00:00Z',
    updated_at: '2026-12-13T10:00:00Z',
});

test('shortcuts are normalised like the server', () => {
    assert.equal(normalizeShortcut('/Hours '), 'hours');
    assert.equal(normalizeShortcut('Kargo Süresi!'), 'kargo-süresi');
    assert.equal(normalizeShortcut('///'), '');
});

test('"/" at the start of the box is a query', () => {
    assert.equal(slashQuery('/ho'), 'ho');
    assert.equal(slashQuery('/'), '');
    assert.equal(slashQuery('hi /ho'), null);
    assert.equal(slashQuery('/ho w'), null);
});

test('a query matches shortcut prefixes and, from two letters, text', () => {
    const list = [reply('hours', 'We open at 9'), reply('bye', 'Goodbye')];
    assert.deepEqual(
        matchQuickReplies(list, '').map((r) => r.shortcut),
        ['hours', 'bye'],
    );
    assert.deepEqual(
        matchQuickReplies(list, 'ho').map((r) => r.shortcut),
        ['hours'],
    );
    assert.deepEqual(
        matchQuickReplies(list, 'good').map((r) => r.shortcut),
        ['bye'],
    );
    assert.equal(matchQuickReplies(list, 'x').length, 0);
});

test('variables are filled like the server does', () => {
    assert.equal(
        renderQuickReply('Merhaba {{contact.name}}', 'Ayşe', 'Ali'),
        'Merhaba Ayşe',
    );
    assert.equal(
        renderQuickReply('Merhaba {{contact.name}}', '', 'Ali'),
        'Merhaba',
    );
    assert.equal(
        renderQuickReply('{{ agent.name }}: {{contact.name}}', 'Can', 'Ali'),
        'Ali: Can',
    );
});
