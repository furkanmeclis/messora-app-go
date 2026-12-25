import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QuickReply } from './types.ts';
import {
    matchQuickReplies,
    normalizeShortcut,
    quickReplyParts,
    renderQuickReply,
    slashQuery,
    unknownVariables,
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

test('the shortcut itself comes before texts that contain it', () => {
    const list = [
        reply('iban', 'Hesap bilgileri ödeme sayfasında'),
        reply('ödeme-plan', 'Taksit'),
        reply('ödeme', 'Kartla ya da havaleyle'),
    ];
    assert.deepEqual(
        matchQuickReplies(list, 'ödeme').map((r) => r.shortcut),
        ['ödeme', 'ödeme-plan', 'iban'],
    );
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

test('replies are found whatever the letters', () => {
    const list = [
        reply('kargo-süresi', 'İstanbul içi yarın'),
        reply('iade', 'Işıkta bekleyin'),
    ];
    const found = (q: string) => matchQuickReplies(list, q).map((r) => r.id);
    assert.deepEqual(found('kargo-sur'), ['kargo-süresi']);
    assert.deepEqual(found('istanbul'), ['kargo-süresi']);
    assert.deepEqual(found('isik'), ['iade']);
});

test('placeholders that will not be filled in are found', () => {
    assert.deepEqual(
        unknownVariables(
            'Hi {{first_name}} {{ contact.name }} {{agent.name}} {{1}} {{1}}',
        ),
        ['{{first_name}}', '{{1}}'],
    );
    assert.deepEqual(unknownVariables('Hi {name} {{contact.name}}'), []);
    assert.deepEqual(quickReplyParts('a {{x}}'), [
        { text: 'a ', unknown: false },
        { text: '{{x}}', unknown: true },
    ]);
});
