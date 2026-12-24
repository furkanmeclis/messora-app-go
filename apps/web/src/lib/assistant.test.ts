import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    applyEvent,
    argsSummary,
    parseEvents,
    pendingCalls,
    resultSummary,
    safeHref,
    suggestionsFor,
    type AssistantMessage,
    type LiveState,
} from './assistant.ts';

const msg = (over: Partial<AssistantMessage> = {}): AssistantMessage => ({
    id: 'm1',
    role: 'assistant',
    status: 'complete',
    parts: [],
    created_at: '2026-11-29T10:00:00Z',
    error_code: null,
    usage: {
        input_tokens: 0,
        output_tokens: 0,
        credits: 0,
        steps: 0,
        tool_calls: 0,
    },
    ...over,
});

test('parseEvents keeps the incomplete tail and drops heartbeats', () => {
    const { events, rest } = parseEvents(
        ': ping\n\nevent: text\ndata: {"delta":"Mer"}\n\nevent: text\ndata: {"delta":"ha',
    );
    assert.deepEqual(events, [{ event: 'text', data: { delta: 'Mer' } }]);
    assert.equal(rest, 'event: text\ndata: {"delta":"ha');
    const next = parseEvents(rest + 'ba"}\n\nevent: nope\ndata: {}\n\n');
    assert.deepEqual(next.events, [{ event: 'text', data: { delta: 'haba' } }]);
});

test('applyEvent streams text and tool calls into the message', () => {
    let s: LiveState = {
        messages: [msg({ id: 'local-1', role: 'user' })],
        streaming: null,
        error: null,
    };
    s = applyEvent(s, {
        event: 'message',
        data: msg({ id: 'u1', role: 'user' }),
    });
    assert.deepEqual(
        s.messages.map((m) => m.id),
        ['u1'],
    );
    s = applyEvent(s, { event: 'start', data: { message_id: 'a1' } });
    s = applyEvent(s, { event: 'text', data: { delta: 'Bakı' } });
    s = applyEvent(s, { event: 'text', data: { delta: 'yorum.' } });
    s = applyEvent(s, {
        event: 'tool',
        data: { type: 'tool', id: 'c1', name: 'search', state: 'running' },
    });
    s = applyEvent(s, {
        event: 'tool',
        data: { type: 'tool', id: 'c1', name: 'search', state: 'done' },
    });
    const a = s.messages[1];
    assert.ok(a);
    assert.equal(a.parts.length, 2);
    assert.equal(a.parts[0]?.text, 'Bakıyorum.');
    assert.equal(a.parts[1]?.state, 'done');
    s = applyEvent(s, {
        event: 'done',
        data: {
            message: msg({
                id: 'a1',
                status: 'pending_approval',
                parts: [
                    {
                        type: 'tool',
                        id: 'c2',
                        name: 'create_contact',
                        state: 'pending',
                    },
                ],
            }),
        },
    });
    assert.equal(s.streaming, null);
    assert.equal(pendingCalls(s.messages[1]).length, 1);
});

test('summaries of tool cards', () => {
    assert.equal(
        argsSummary({ q: 'Ayşe', limit: 5, ids: [1, 2], idempotency_key: 'x' }),
        'q: Ayşe · limit: 5 · ids: [2]',
    );
    assert.ok(argsSummary({ text: 'x'.repeat(500) }).length <= 120);
    assert.deepEqual(
        resultSummary({
            type: 'tool',
            result: { data: [1, 2, 3], total: 40 },
        }),
        { kind: 'ok', count: 40 },
    );
    assert.deepEqual(
        resultSummary({
            type: 'tool',
            result: { error: { code: 'FORBIDDEN', message: 'No' } },
        }),
        { kind: 'error', message: 'No' },
    );
    assert.deepEqual(resultSummary({ type: 'tool' }), { kind: 'none' });
});

test('only safe links are followed', () => {
    assert.equal(safeHref('/contacts/1'), '/contacts/1');
    assert.equal(
        safeHref('https://messora.tech/help'),
        'https://messora.tech/help',
    );
    assert.equal(safeHref('mailto:a@b.c'), 'mailto:a@b.c');
    for (const bad of [
        'javascript:alert(1)',
        '//evil.example',
        'http://evil.example',
        'data:text/html,x',
        '/\\evil',
        '',
    ]) {
        assert.equal(safeHref(bad), null, bad);
    }
});

test('suggestions follow the member tools', () => {
    assert.deepEqual(
        suggestionsFor([{ category: 'contacts' }, { category: 'inbox' }]),
        ['unread', 'contacts'],
    );
    assert.deepEqual(suggestionsFor([]), []);
});

test('the side panel suggests one question per category', () => {
    assert.deepEqual(
        suggestionsFor([{ category: 'market' }, { category: 'inbox' }], true),
        ['unread', 'extensions'],
    );
});

test('the market, AI profiles and support packs bring two suggestions each', () => {
    assert.deepEqual(
        suggestionsFor([
            { category: 'market' },
            { category: 'ai_profiles' },
            { category: 'support' },
        ]),
        [
            'extensions',
            'installedExtensions',
            'aiProfiles',
            'aiProfileHandoff',
            'supportTickets',
            'supportWaiting',
        ],
    );
    assert.deepEqual(suggestionsFor([{ category: 'market' }]), [
        'extensions',
        'installedExtensions',
    ]);
});
