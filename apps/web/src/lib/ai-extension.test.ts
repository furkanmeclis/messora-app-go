import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiExtensionText, collapseExtensionErrors } from './ai-extension.ts';
import en from '../i18n/messages/en/inbox.ts';
import tr from '../i18n/messages/tr/inbox.ts';
import de from '../i18n/messages/de/inbox.ts';
import es from '../i18n/messages/es/inbox.ts';
import fr from '../i18n/messages/fr/inbox.ts';
import it from '../i18n/messages/it/inbox.ts';

test('aiExtensionText names the text of an inactive AI extension state', () => {
    assert.equal(
        aiExtensionText('not_installed'),
        'inbox.ai.extension.not_installed',
    );
    assert.equal(
        aiExtensionText('not_entitled'),
        'inbox.ai.extension.not_entitled',
    );
    assert.equal(aiExtensionText('paused'), 'inbox.ai.extension.paused');
    assert.equal(
        aiExtensionText('requires_inactive'),
        'inbox.ai.extension.requires_inactive',
    );
    // Any other detail (an AI error's text) is not a state.
    assert.equal(aiExtensionText('timeout'), null);
    assert.equal(aiExtensionText(''), null);
    assert.equal(aiExtensionText(undefined), null);
    assert.equal(aiExtensionText(null), null);
});

test('every language has the state texts, not the raw codes', () => {
    for (const [lang, m] of Object.entries({ en, tr, de, es, fr, it })) {
        const ext = (m as { ai: { extension: Record<string, string> } }).ai
            .extension;
        for (const s of [
            'not_installed',
            'not_entitled',
            'paused',
            'requires_inactive',
        ]) {
            assert.ok(ext?.[s], `${lang}: ${s}`);
            assert.ok(
                ext[s] !== s && !ext[s].includes('_'),
                `${lang}: ${s} is the raw code`,
            );
        }
    }
    // Formal address in tr, es and it.
    assert.match(tr.ai.extension.not_installed, /kurun/);
    assert.match(es.ai.extension.not_installed, /Instálela/);
    assert.match(it.ai.extension.not_installed, /La installi/);
});

const item = (
    id: string,
    kind: string,
    data: Record<string, unknown> = {},
) => ({ id, kind, data });

test('collapseExtensionErrors keeps one "AI extension inactive" error', () => {
    // Suggest mode: the AI fails once per inbound message.
    const items = [
        item('1', 'ai_error', {
            reason: 'extension_inactive',
            detail: 'not_installed',
        }),
        item('2', 'note_added'),
        item('3', 'ai_error', {
            reason: 'extension_inactive',
            detail: 'not_installed',
        }),
        item('4', 'ai_error', { reason: 'ai_error', detail: 'timeout' }),
        item('5', 'ai_error', {
            reason: 'extension_inactive',
            detail: 'paused',
        }),
        item('6', 'ai_reply_sent'),
    ];
    assert.deepEqual(
        collapseExtensionErrors(items).map((a) => a.id),
        ['2', '4', '5', '6'],
    );
    // Without such errors the list is the same.
    const plain = [
        item('1', 'ai_error', { detail: 'timeout' }),
        item('2', 'closed'),
    ];
    assert.deepEqual(collapseExtensionErrors(plain), plain);
    assert.deepEqual(collapseExtensionErrors([]), []);
});
