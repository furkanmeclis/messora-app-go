import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    byWamid,
    canQuote,
    isMediaType,
    quoteOf,
    replyTarget,
    snippetOf,
    SNIPPET_MAX,
    validWamid,
} from './quote.ts';
import type { InboxMessage } from './types.ts';

const base = {
    id: 'm1',
    direction: 'inbound',
    type: 'text',
    body: 'Siparişim nerede?',
    status: 'received',
    wamid: 'wamid.1',
    media: null,
    template: null,
} as unknown as InboxMessage;

test('canQuote needs a sent message and an open window', () => {
    assert.equal(canQuote(base, true), true);
    assert.equal(canQuote(base, false), false);
    assert.equal(canQuote({ ...base, wamid: null }, true), false);
    assert.equal(canQuote({ ...base, type: 'reaction' }, true), false);
    const out = { ...base, direction: 'outbound' } as InboxMessage;
    assert.equal(canQuote({ ...out, status: 'read' }, true), true);
    assert.equal(canQuote({ ...out, status: 'pending' }, true), false);
    assert.equal(canQuote({ ...out, status: 'failed' }, true), false);
});

test('snippetOf collapses whitespace and shortens by grapheme', () => {
    assert.equal(snippetOf('  a\n\n b\tc '), 'a b c');
    assert.equal(snippetOf('kısa'), 'kısa');
    const long = 'x'.repeat(SNIPPET_MAX + 10);
    const cut = snippetOf(long);
    assert.equal([...cut].length, SNIPPET_MAX);
    assert.ok(cut.endsWith('…'));
    // A family emoji (one grapheme of several code points) is not split.
    const family = '👨‍👩‍👧';
    assert.equal(snippetOf(family.repeat(5), 3), family.repeat(2) + '…');
});

test('quoteOf describes text, media and template messages', () => {
    assert.deepEqual(quoteOf(base), {
        id: 'm1',
        wamid: 'wamid.1',
        direction: 'inbound',
        type: 'text',
        snippet: 'Siparişim nerede?',
    });
    assert.equal(quoteOf({ ...base, wamid: null }), null);
    const doc = quoteOf({
        ...base,
        type: 'document',
        body: '',
        media: {
            id: 'f1',
            mime_type: 'application/pdf',
            filename: 'fatura.pdf',
            size_bytes: 10,
            status: 'stored',
        },
    } as InboxMessage);
    assert.equal(doc?.snippet, '');
    assert.equal(doc?.filename, 'fatura.pdf');
    const tpl = quoteOf({
        ...base,
        direction: 'outbound',
        type: 'template',
        body: '[template] siparis',
        template: {
            version: 1,
            source: 'sent',
            name: 'siparis',
            language: 'tr',
            body: { text: 'Merhaba Deniz,  siparişiniz hazır.', raw_text: '' },
        },
    } as unknown as InboxMessage);
    assert.equal(tpl?.snippet, 'Merhaba Deniz, siparişiniz hazır.');
});

test('isMediaType', () => {
    assert.equal(isMediaType('image'), true);
    assert.equal(isMediaType('sticker'), true);
    assert.equal(isMediaType('text'), false);
});

test('byWamid indexes the loaded messages that reached WhatsApp', () => {
    const map = byWamid([
        base,
        { ...base, id: 'm2', wamid: null },
        { ...base, id: 'm3', wamid: 'wamid.3' },
    ]);
    assert.deepEqual([...map.keys()], ['wamid.1', 'wamid.3']);
    assert.equal(map.get('wamid.3')?.id, 'm3');
});

test('replyTarget quotes free-form messages only', () => {
    const q = { wamid: 'wamid.1' };
    assert.deepEqual(replyTarget('text', q), { reply_to: 'wamid.1' });
    assert.deepEqual(replyTarget('image', q), { reply_to: 'wamid.1' });
    assert.deepEqual(replyTarget('template', q), {});
    assert.deepEqual(replyTarget('reaction', q), {});
    assert.deepEqual(replyTarget('text', null), {});
});

test('validWamid accepts Meta ids and refuses anything else', () => {
    assert.equal(
        validWamid(
            'wamid.HBgMOTA1MzIxMjM0NTY3FQIAERgSMjU0RkJBQ0E4QjM3QzFGRTlGAA==',
        ),
        true,
    );
    assert.equal(validWamid('wamid.e2e-1'), true);
    assert.equal(validWamid(''), false);
    assert.equal(validWamid('wamid 1'), false);
    assert.equal(validWamid('a'.repeat(201)), false);
});
