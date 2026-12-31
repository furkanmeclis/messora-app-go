import {
    applyEvent,
    createUtf8Decoder,
    emptyLive,
    localUserMessage,
    messageText,
    parseEvents,
    resultSummary,
    suggestionsFor,
    type AssistantMessage,
    type RunEvent,
} from '@/features/assistant/logic';
import { streamAssistant } from '@/features/assistant/stream';
import { privacyLines, toolFacts, toolTitle } from '@/features/assistant/tools';
import { ApiError } from '@/api/errors';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-application', () => ({
    nativeApplicationVersion: '1.0.2',
    nativeBuildVersion: '20',
}));

const msg = (id: string, text: string): AssistantMessage => ({
    id,
    role: 'assistant',
    status: 'complete',
    parts: [{ type: 'text', text }],
    created_at: '2026-11-29T00:00:00Z',
    error_code: null,
    usage: {
        input_tokens: 1,
        output_tokens: 1,
        credits: 0,
        steps: 1,
        tool_calls: 0,
    },
});

describe('parseEvents', () => {
    test('keeps an event split over chunks for the next one', () => {
        const a = parseEvents('event: text\ndata: {"del');
        expect(a.events).toEqual([]);
        const b = parseEvents(
            a.rest + 'ta":"Mer"}\n\nevent: text\ndata: {"delta":"haba"}\n\n',
        );
        expect(b.events).toEqual([
            { event: 'text', data: { delta: 'Mer' } },
            { event: 'text', data: { delta: 'haba' } },
        ]);
        expect(b.rest).toBe('');
    });

    test('drops comments, unknown events and broken JSON; joins data lines', () => {
        const { events } = parseEvents(
            ': heartbeat\n\nevent: ping\ndata: {}\n\nevent: text\ndata: {oops\n\n' +
                'event: error\r\ndata: {"code":"AI_BUSY",\r\ndata: "message":"x"}\r\n\r\n',
        );
        expect(events).toEqual([
            { event: 'error', data: { code: 'AI_BUSY', message: 'x' } },
        ]);
    });
});

test('the UTF-8 fallback decoder keeps characters split over chunks', () => {
    const saved = (globalThis as { TextDecoder?: unknown }).TextDecoder;
    delete (globalThis as { TextDecoder?: unknown }).TextDecoder;
    try {
        const decode = createUtf8Decoder();
        const bytes = Array.from(new TextEncoder().encode('Ayşe 🎉'));
        expect(
            decode(Uint8Array.from(bytes.slice(0, 3))) +
                decode(Uint8Array.from(bytes.slice(3, 7))) +
                decode(Uint8Array.from(bytes.slice(7))),
        ).toBe('Ayşe 🎉');
    } finally {
        (globalThis as { TextDecoder?: unknown }).TextDecoder = saved;
    }
});

test('a run folds into the thread: user message, streamed text, tool, done', () => {
    let s = { ...emptyLive, messages: [localUserMessage('Hi')] };
    const stored = { ...msg('u1', 'Hi'), role: 'user' as const };
    const events: RunEvent[] = [
        { event: 'message', data: stored },
        { event: 'start', data: { message_id: 'a1' } },
        { event: 'text', data: { delta: 'Hel' } },
        { event: 'text', data: { delta: 'lo' } },
        {
            event: 'tool',
            data: { type: 'tool', id: 'c1', name: 'x', state: 'running' },
        },
        {
            event: 'tool',
            data: {
                type: 'tool',
                id: 'c1',
                name: 'x',
                state: 'pending',
                write: true,
            },
        },
    ];
    s = events.reduce(applyEvent, s);
    expect(s.messages.map((m) => m.id)).toEqual(['u1', 'a1']);
    expect(s.streaming).toBe('a1');
    const a1 = s.messages[1]!;
    expect(a1.parts).toHaveLength(2);
    expect(a1.parts[0]!.text).toBe('Hello');
    expect(a1.parts[1]!.state).toBe('pending');
    s = applyEvent(s, {
        event: 'done',
        data: { message: msg('a1', 'Hello!') },
    });
    expect(s.streaming).toBeNull();
    expect(messageText(s.messages[1]!)).toBe('Hello!');
    s = applyEvent(s, {
        event: 'error',
        data: { code: 'AI_BUSY', message: '' },
    });
    expect(s.error?.code).toBe('AI_BUSY');
});

test('tool card summaries', () => {
    expect(
        resultSummary({ type: 'tool', result: { data: [1, 2], total: 7 } }),
    ).toEqual({
        kind: 'ok',
        count: 7,
    });
    expect(
        resultSummary({ type: 'tool', result: { error: { message: 'No' } } }),
    ).toMatchObject({ kind: 'error', message: 'No' });
    expect(resultSummary({ type: 'tool' })).toEqual({ kind: 'none' });
    expect(
        suggestionsFor([{ category: 'contacts' }, { category: 'inbox' }]),
    ).toEqual(['unread', 'contacts']);
});

// ── Tools in the reader's words ─────────────────────────────────────────

const tr = createTranslator(dictionaries.tr, 'tr');

test('the market, AI profiles and support packs bring their suggestions and titles', () => {
    expect(
        suggestionsFor([
            { category: 'market' },
            { category: 'ai_profiles' },
            { category: 'support' },
        ]),
    ).toEqual([
        'extensions',
        'installedExtensions',
        'aiProfiles',
        'aiProfileHandoff',
        'supportTickets',
        'supportWaiting',
    ]);
    expect(tr('assistant.suggestions.extensions.prompt')).toBe(
        'Hangi eklentiler var?',
    );
    for (const name of [
        'list_extensions',
        'get_extension',
        'list_installed_extensions',
        'list_extension_connections',
        'install_extension',
        'list_extension_states',
        'suggest_extension',
        'get_extension_settings',
        'update_extension_settings',
        'list_ai_profiles',
        'get_ai_profile',
        'update_ai_profile',
        'set_conversation_ai_mode',
        'list_unanswered_questions',
        'suggest_question_groups',
        'merge_unanswered_questions',
        'split_unanswered_question',
        'answer_unanswered_question',
        'list_question_answers',
        'get_support_options',
        'list_support_tickets',
        'get_support_ticket',
        'create_support_ticket',
        'reply_to_support_ticket',
    ]) {
        expect(toolTitle(tr, { type: 'tool', name, title: 'API' })).not.toBe(
            'API',
        );
    }
});

test('partner, referral and data request reads have their own titles', () => {
    for (const name of [
        'get_partner_usage',
        'get_referrals',
        'list_data_requests',
        'get_data_request',
    ]) {
        expect(toolTitle(tr, { type: 'tool', name, title: 'API' })).not.toBe(
            'API',
        );
    }
    expect(
        toolTitle(tr, {
            type: 'tool',
            name: 'list_data_requests',
            title: 'API',
        }),
    ).toBe('Veri taleplerine bakma');
});

test('a tool call reads in the language of the app', () => {
    expect(
        toolTitle(tr, {
            type: 'tool',
            name: 'list_automations',
            title: 'List automations',
        }),
    ).toBe('Otomasyonlara bakma');
    // A tool of a newer API keeps the API's title.
    expect(toolTitle(tr, { type: 'tool', name: 'x_new', title: 'New' })).toBe(
        'New',
    );
    expect(
        toolFacts(
            tr,
            {
                name: 'kargo',
                category: 'UTILITY',
                components: [{ type: 'BODY', text: 'Kargonuz yolda.' }],
                limit: 5,
                idempotency_key: 'k',
            },
            'tr-TR',
        ),
    ).toEqual([
        { label: 'Ad', value: 'kargo' },
        { label: 'Kategori', value: 'Hizmet' },
        { label: 'Metin', value: 'Kargonuz yolda.' },
    ]);
});

test('a call that waits for approval hides nothing it would change', () => {
    const args = {
        contactId: '019a8c2e-4f1b-7a02-9c3d-5e7a10000001',
        ids: ['019a8c2e-4f1b-7a02-9c3d-5e7a10000001'],
        action: 'add_tag',
        max_mps: 10,
        active: false,
    };
    expect(toolFacts(tr, args, 'tr-TR').map((f) => f.label)).not.toContain(
        'Kayıt',
    );
    expect(toolFacts(tr, args, 'tr-TR', true)).toEqual([
        { label: 'Kayıt', value: '…10000001' },
        { label: 'Kişiler', value: '1 kayıt' },
        { label: 'İşlem', value: 'Etiketi ekle' },
        { label: 'Max mps', value: '10' },
        { label: 'Açık', value: 'Hayır' },
    ]);
});

test('a segment waiting for approval shows its rules', () => {
    const facts = toolFacts(
        tr,
        {
            name: 'VIP',
            definition: {
                op: 'and',
                rules: [
                    {
                        field: 'tag',
                        operator: 'has_any',
                        value: ['vip', 'b2b'],
                    },
                    {
                        op: 'or',
                        not: true,
                        rules: [
                            { field: 'opted_out', operator: 'is_true' },
                            {
                                field: 'last_inbound_at',
                                operator: 'older_than_days',
                                value: 30,
                            },
                        ],
                    },
                ],
            },
        },
        'tr-TR',
        true,
    );
    expect(facts).toEqual([
        { label: 'Ad', value: 'VIP' },
        {
            label: 'Kurallar',
            value: 'tag has_any vip, b2b AND (NOT (opted_out is_true OR last_inbound_at older_than_days 30))',
        },
    ]);
});

test('a value the approval would clear is shown as cleared', () => {
    const args = {
        offerId: '019a8c2e-4f1b-7a02-9c3d-5e7a10000001',
        description: '',
        media_asset_id: '',
        assignee_id: null,
        tags: [],
        cursor: '',
    };
    expect(toolFacts(tr, args, 'tr-TR', true)).toEqual([
        { label: 'Kayıt', value: '…10000001' },
        { label: 'Açıklama', value: 'Boşaltılacak' },
        { label: 'Dosya', value: 'Boşaltılacak' },
        { label: 'Atanan', value: 'Boşaltılacak' },
        { label: 'Etiket', value: 'Boşaltılacak' },
    ]);
    // A call that already ran says only what it was given.
    expect(toolFacts(tr, args, 'tr-TR')).toEqual([]);
    for (const d of Object.values(dictionaries))
        expect(d.assistant.tool.cleared).toBeTruthy();
});

test('a template waiting for approval shows headers, buttons and cards', () => {
    const value = toolFacts(
        tr,
        {
            components: [
                {
                    type: 'HEADER',
                    format: 'IMAGE',
                    example: {
                        header_handle: ['https://cdn.example.com/kis.jpg'],
                    },
                },
                {
                    type: 'BODY',
                    text: 'Merhaba {{1}}',
                    example: { body_text: [['Ayşe']] },
                },
                { type: 'FOOTER', text: 'Messora Moda' },
                {
                    type: 'BUTTONS',
                    buttons: [
                        {
                            type: 'URL',
                            text: 'Satın al',
                            url: 'https://shop.example.com/{{1}}',
                        },
                        {
                            type: 'PHONE_NUMBER',
                            text: 'Ara',
                            phone_number: '+902125550123',
                        },
                        { type: 'QUICK_REPLY', text: 'İlgilenmiyorum' },
                        { type: 'COPY_CODE', example: 'KIS25' },
                    ],
                },
                {
                    type: 'CAROUSEL',
                    cards: [
                        {
                            components: [
                                {
                                    type: 'HEADER',
                                    format: 'VIDEO',
                                    example: { header_handle: ['4::aW1hZ2U'] },
                                },
                                { type: 'BODY', text: 'Mont' },
                                {
                                    type: 'BUTTONS',
                                    buttons: [
                                        {
                                            type: 'URL',
                                            text: 'Gör',
                                            url: 'https://evil.example/x',
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                { type: 'LIMITED_TIME_OFFER', has_expiration: true },
            ],
        },
        'tr-TR',
        true,
    )[0]!.value;
    expect(value.split('\n')).toEqual([
        'Başlık: Görsel, https://cdn.example.com/kis.jpg',
        'Merhaba {{1}}',
        'Alt bilgi: Messora Moda',
        'Düğme (Bağlantı): Satın al → https://shop.example.com/{{1}}',
        'Düğme (Telefon): Ara → +902125550123',
        'Düğme (Hızlı yanıt): İlgilenmiyorum',
        'Düğme (Kod kopyalama): KIS25',
        'Kart 1',
        'Başlık: Video, 4::aW1hZ2U',
        'Mont',
        'Düğme (Bağlantı): Gör → https://evil.example/x',
        'Limited time offer: Has expiration: Evet',
    ]);
});

// ── The stream reader ─────────────────────────────────────────────────

function sseResponse(chunks: string[], status = 200) {
    const enc = new TextEncoder();
    let i = 0;
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        json: async () => ({}),
        body: {
            getReader: () => ({
                read: async () =>
                    i < chunks.length
                        ? { done: false, value: enc.encode(chunks[i++]!) }
                        : { done: true, value: undefined },
            }),
        },
    };
}

function jsonResponse(status: number, body: unknown) {
    return {
        ok: false,
        status,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => body,
        body: null,
    };
}

const manager = {
    accessToken: jest.fn(async () => 'old'),
    renewAfterExpiry: jest.fn(async () => 'new'),
};

test('streams events with the bearer token, refreshing once after expiry', async () => {
    const seen: RunEvent[] = [];
    const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(
            jsonResponse(401, { error: { code: 'ACCESS_TOKEN_EXPIRED' } }),
        )
        .mockResolvedValueOnce(
            sseResponse([
                'event: start\ndata: {"message_id":"a1"}\n\nevent: te',
                'xt\ndata: {"delta":"Hi"}\n\n',
                'event: done\ndata: {"message":{"id":"a1"}}',
            ]),
        );
    await streamAssistant({
        origin: 'https://app.messora.tech',
        sessionId: 'ws',
        path: '/assistant/threads/t1/messages',
        body: { text: 'Hello' },
        locale: 'tr-TR',
        onEvents: (e) => seen.push(...e),
        fetch: fetchMock as never,
        manager: manager as never,
    });
    expect(seen.map((e) => e.event)).toEqual(['start', 'text', 'done']);
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(
        'https://app.messora.tech/api/v1/assistant/threads/t1/messages',
    );
    expect(init.headers.Authorization).toBe('Bearer new');
    expect(init.headers.Accept).toBe('text/event-stream');
    expect(init.headers['Accept-Language']).toBe('tr-TR');
    // The API knows which app approves (an old one cannot show a privacy
    // declaration).
    expect(init.headers['X-App-Version']).toBe('1.0.2');
    expect(JSON.parse(init.body)).toEqual({ text: 'Hello' });
    expect(manager.renewAfterExpiry).toHaveBeenCalledWith('ws', 'old');
});

test('an error before the stream starts throws the API error', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
        jsonResponse(409, {
            error: { code: 'ASSISTANT_BUSY', message: 'busy' },
        }),
    );
    await expect(
        streamAssistant({
            origin: 'https://app.messora.tech',
            sessionId: 'ws',
            path: '/x',
            body: {},
            onEvents: () => undefined,
            fetch: fetchMock as never,
            manager: manager as never,
        }),
    ).rejects.toEqual(expect.any(ApiError));
});

test('installing an extension shows its privacy declaration before approval', () => {
    const lines = privacyLines(tr, {
        key: 'welcome-pack',
        name: 'Karşılama paketi',
        version: '1.0.0',
        privacy: {
            version: 2,
            text_hash: 'h',
            role: 'Messora işler',
            flows: [],
            stored: [
                {
                    data: ['telefon'],
                    form: 'encrypted',
                    retention: '30_days',
                    purpose: 'Sipariş eşleme',
                },
            ],
            not_done: ['Mesaj göndermez'],
            responsibility: 'Müşterilerinizi bilgilendirin',
            subprocessor: false,
        },
    });
    expect(lines[0]).toBe('“Karşılama paketi” gizlilik beyanı (sürüm 2)');
    const all = lines.join('\n');
    expect(all).toContain('Mesaj göndermez');
    expect(all).toContain('Veriyi kim işler: Messora işler');
    expect(all).toContain('Sipariş eşleme (şifreli, 30 gün)');
    expect(all).toContain(
        'Sizin sorumluluğunuz: Müşterilerinizi bilgilendirin',
    );
    expect(lines[lines.length - 1]).toContain('kabul edilir');
});
