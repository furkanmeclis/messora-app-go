import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    availableStepTypes,
    availableTriggerTypes,
    describeTrigger,
    eventVariablesOf,
    extensionActions,
    extensionIconSvg,
    lockedStep,
    stepExtension,
    type ExtensionPoints,
    newExtensionAction,
    pointName,
    pointTitle,
    triggerGroups,
    triggerTitle,
    newStep,
    pendingSetup,
    placeholderLabel,
    PLACEHOLDERS,
    CONDITION_FIELDS,
    suggestedCooldown,
    stepFromApi,
    stepProblems,
    stepToApi,
    summarizeStep,
    triggerFromApi,
    triggerProblems,
    triggerToApi,
    unknownPlaceholder,
    type EditorStep,
} from './model.ts';
import automations from '../../../i18n/messages/en/automations.ts';
import { createTranslator } from '../../../i18n/translate.ts';
import type { AutomationStep } from '../../../lib/types.ts';

const en = createTranslator({ automations } as never, 'en') as typeof t;

// Messages are not needed: keys stand in for them.
const t = ((key: string) => key) as unknown as Parameters<
    typeof stepProblems
>[1];

const fields = (s: EditorStep, open?: Set<string>) =>
    stepProblems(s, t, open).map((p) => p.field);

test('AI steps round-trip through the API shape', () => {
    const raw = {
        id: 'x1',
        type: 'ai_extract_fields',
        fields: [{ key: 'name', label: 'Ad' }, { key: 'attr:city' }],
        prompt: 'only Turkish cities',
        retry: { max: 2, backoff: 30 },
    };
    const s = stepFromApi(raw, 'x1');
    assert.deepEqual(stepToApi(s), {
        id: 'x1',
        type: 'ai_extract_fields',
        fields: [{ key: 'name', label: 'Ad' }, { key: 'attr:city' }],
        prompt: 'only Turkish cities',
        retry: { max: 2, backoff: 30 },
    });
    const intent = stepFromApi(
        { id: 'i', type: 'ai_detect_intent', intents: ['order_status'] },
        'i',
    );
    assert.deepEqual(stepToApi(intent), {
        id: 'i',
        type: 'ai_detect_intent',
        intents: ['order_status'],
    });
    const note = stepFromApi(
        { id: 'n', type: 'add_internal_note', text: 'hi', for_ai: true },
        'n',
    );
    assert.deepEqual(stepToApi(note), {
        id: 'n',
        type: 'add_internal_note',
        text: 'hi',
        for_ai: true,
    });
});

test('a retry policy is only sent for retryable steps and when on', () => {
    const tag = { ...newStep('add_tag', 'a'), tag: 'x' };
    assert.equal(
        stepToApi({ ...tag, retry: { max: 3, backoff: 10 } }).retry,
        undefined,
    );
    const reply = { ...newStep('reply', 'r'), text: 'hi' };
    assert.equal(
        stepToApi({ ...reply, retry: { max: 0, backoff: 10 } }).retry,
        undefined,
    );
    assert.deepEqual(
        stepToApi({ ...reply, retry: { max: 2, backoff: 5 } }).retry,
        {
            max: 2,
            backoff: 5,
        },
    );
});

test('retry validation', () => {
    const reply = { ...newStep('reply', 'r'), text: 'hi' };
    assert.deepEqual(fields({ ...reply, retry: { max: 2, backoff: 5 } }), []);
    assert.deepEqual(fields({ ...reply, retry: { max: 11, backoff: 5 } }), [
        'retry.max',
    ]);
    assert.deepEqual(fields({ ...reply, retry: { max: 1, backoff: 0 } }), [
        'retry.backoff',
    ]);
    assert.deepEqual(fields({ ...reply, retry: { max: 1, backoff: 3601 } }), [
        'retry.backoff',
    ]);
});

test('intent validation', () => {
    const s = newStep('ai_detect_intent', 'i');
    assert.deepEqual(fields(s), ['intents']);
    assert.deepEqual(fields({ ...s, intents: ['order_status'] }), []);
    assert.deepEqual(fields({ ...s, intents: ['Order Status'] }), ['intents']);
    assert.deepEqual(fields({ ...s, intents: ['other'] }), ['intents']);
    assert.deepEqual(
        fields({
            ...s,
            intents: Array.from({ length: 21 }, (_, i) => `i${i}`),
        }),
        ['intents'],
    );
    assert.deepEqual(fields({ ...s, intents: ['ok'], variable: '1x' }), [
        'variable',
    ]);
});

test('other new step validation', () => {
    assert.deepEqual(fields(newStep('ai_generate_message', 'g')), ['prompt']);
    assert.deepEqual(fields(newStep('add_internal_note', 'n')), ['text']);
    assert.deepEqual(fields(newStep('ai_classify_segment', 'c')), ['tags']);
    assert.deepEqual(
        fields({ ...newStep('ai_classify_segment', 'c'), tags: ['vip'] }),
        [],
    );
    assert.deepEqual(
        fields({
            ...newStep('ai_classify_segment', 'c'),
            tags: ['vip'],
            group_ids: ['g'],
        }),
        ['tags'],
    );
    const ex = newStep('ai_extract_fields', 'e');
    assert.deepEqual(fields(ex), []);
    assert.deepEqual(
        fields({ ...ex, fields: [{ key: 'phone', label: '', rowKey: 'k' }] }),
        ['fields'],
    );
    assert.deepEqual(fields(newStep('ai_auto_reply', 'a')), []);
    assert.deepEqual(fields(newStep('handoff_to_human', 'h')), []);
});

test('setup: an open field does not block, and closes once filled', () => {
    const tpl = newStep('send_template', 'follow_template');
    assert.deepEqual(fields(tpl), ['template']);
    assert.deepEqual(fields(tpl, new Set(['template'])), []);
    const setup = [
        { step_id: 'follow_template', field: 'template', label: 'Choose' },
        { step_id: 'positive_assign', field: 'assignee_id', label: 'Agent' },
        { step_id: 'gone', field: 'template', label: 'Removed step' },
    ];
    const assign = newStep('assign', 'positive_assign');
    assert.deepEqual(
        pendingSetup(setup, [tpl, assign]).map((s) => s.step_id),
        ['follow_template', 'positive_assign'],
    );
    const filled = { ...tpl, template: { name: 'follow', language: 'tr' } };
    assert.deepEqual(
        pendingSetup(setup, [filled, { ...assign, assignee_id: 'u1' }]),
        [],
    );
});

test('new triggers convert to and from the API', () => {
    const w = triggerFromApi({ minutes: 30, include_answered: true });
    assert.deepEqual(triggerToApi('window_closing', w), {
        minutes: 30,
        include_answered: true,
    });
    // window_closing defaults to 60 minutes.
    assert.deepEqual(triggerToApi('window_closing', triggerFromApi({})), {
        minutes: 60,
    });
    const n = triggerFromApi({ no_reply_from: 'agent', minutes: 15 });
    assert.deepEqual(
        triggerToApi('no_reply', { ...n, include_campaigns: true }),
        {
            no_reply_from: 'agent',
            minutes: 15,
        },
    );
    assert.deepEqual(
        triggerToApi('reaction', triggerFromApi({ reaction: 'negative' })),
        { reaction: 'negative' },
    );
    assert.deepEqual(
        triggerToApi(
            'ai_escalation',
            triggerFromApi({ reasons: ['customer_request'] }),
        ),
        { reasons: ['customer_request'] },
    );
    assert.deepEqual(
        triggerProblems('window_closing', { ...w, minutes: 2 }, t).map(
            (p) => p.field,
        ),
        ['minutes'],
    );
    assert.deepEqual(
        triggerProblems('no_reply', { ...n, minutes: 50000 }, t).map(
            (p) => p.field,
        ),
        ['minutes'],
    );
    assert.equal(
        describeTrigger('window_closing', { minutes: 60 }, t),
        'automations.summary.windowClosing',
    );
});

const shop: ExtensionPoints = {
    extension: 'woocommerce',
    name: 'WooCommerce',
    icon_svg: '',
    connections: [
        { id: 'c1', name: 'Main store', status: 'active' },
        { id: 'c2', name: 'Outlet', status: 'active' },
    ],
    triggers: [
        {
            id: 'order_status_changed',
            label: 'Order status changed',
            params: [
                {
                    key: 'status',
                    type: 'select',
                    label: 'Status',
                    required: true,
                    placeholders: false,
                    max_length: 500,
                    options: [{ value: 'completed', label: 'Completed' }],
                },
            ],
            variables: [{ key: 'order_number', label: 'Order number' }],
        },
    ],
    actions: [
        {
            id: 'add_order_note',
            label: 'Add order note',
            params: [
                {
                    key: 'note',
                    type: 'textarea',
                    label: 'Note',
                    required: true,
                    placeholders: true,
                    max_length: 10,
                    options: [],
                },
                {
                    key: 'status',
                    type: 'select',
                    label: 'Status',
                    required: false,
                    placeholders: false,
                    max_length: 500,
                    options: [{ value: 'completed', label: 'Completed' }],
                },
            ],
            variables: [],
        },
    ],
};

// Interpolating stand-in: the key followed by its values.
const tv = ((key: string, vars?: Record<string, unknown>) =>
    vars
        ? `${key}(${Object.values(vars).join('|')})`
        : key) as unknown as Parameters<typeof stepProblems>[1];

test('extension events convert to and from the API', () => {
    const f = triggerFromApi({
        extension: 'woocommerce',
        event: 'order_status_changed',
        connection_id: 'c2',
        params: { status: 'completed' },
    });
    assert.deepEqual(triggerToApi('extension_event', f), {
        extension: 'woocommerce',
        event: 'order_status_changed',
        connection_id: 'c2',
        params: { status: 'completed' },
    });
    // "Any" store and "any" or empty options are left out.
    assert.deepEqual(
        triggerToApi('extension_event', {
            ...f,
            connection_id: '',
            params: { status: 'any', other: '' },
        }),
        { extension: 'woocommerce', event: 'order_status_changed' },
    );
    assert.deepEqual(
        triggerProblems('extension_event', triggerFromApi({}), t).map(
            (p) => p.field,
        ),
        ['event'],
    );
    // A select left at "any" is fine for a trigger.
    assert.deepEqual(
        triggerProblems('extension_event', { ...f, params: {} }, t, [shop]),
        [],
    );
    assert.equal(
        describeTrigger(
            'extension_event',
            triggerToApi('extension_event', f),
            tv,
            {
                extensions: [shop],
            },
        ),
        'automations.summary.extensionEvent(WooCommerce|Order status changed)' +
            'automations.summary.withParams(Status: Completed)' +
            'automations.summary.onConnection(Outlet)',
    );
    // Without the catalogue the ids stand in for the names.
    assert.equal(
        describeTrigger(
            'extension_event',
            { extension: 'woocommerce', event: 'order_created' },
            tv,
        ),
        'automations.summary.extensionEvent(woocommerce|order_created)',
    );
});

test('extension actions convert, validate and summarize', () => {
    const raw = {
        id: 'e1',
        type: 'extension_action',
        extension: 'woocommerce',
        action: 'add_order_note',
        connection_id: 'c1',
        params: { note: 'Hi {{event:order_number}}' },
    };
    const s = stepFromApi(raw, 'e1');
    assert.deepEqual(stepToApi(s), raw);
    // Not retryable: a retry policy is dropped.
    assert.deepEqual(
        stepToApi({ ...s, connection_id: '', retry: { max: 2, backoff: 5 } }),
        {
            id: 'e1',
            type: 'extension_action',
            extension: 'woocommerce',
            action: 'add_order_note',
            params: { note: 'Hi {{event:order_number}}' },
        },
    );
    assert.deepEqual(fields(newStep('extension_action', 'n')), ['action']);
    const empty = { ...s, params: {} };
    assert.deepEqual(
        stepProblems(empty, t, undefined, [shop]).map((p) => p.field),
        ['params.note'],
    );
    // Without the catalogue the options cannot be checked.
    assert.deepEqual(stepProblems(empty, t).length, 0);
    assert.deepEqual(
        stepProblems(
            { ...s, params: { note: 'ok', status: '{{x}}' } },
            t,
            undefined,
            [shop],
        ).map((p) => p.message),
        ['automations.problems.paramPlaceholders'],
    );
    assert.deepEqual(
        stepProblems(
            { ...s, params: { note: 'far too long' } },
            tv,
            undefined,
            [shop],
        ).map((p) => p.message),
        ['automations.problems.paramTooLong(10)'],
    );
    assert.equal(
        summarizeStep(s, t, { extensions: [shop] }),
        'WooCommerce: Add order note · Main store',
    );
    assert.equal(summarizeStep(s, t), 'woocommerce: add_order_note');
});

test('extension nodes are offered only when an extension has them', () => {
    const types = (x?: ExtensionPoints[]) =>
        availableStepTypes(x).map((s) => s.type);
    assert.ok(!types().includes('extension_action'));
    assert.ok(!types([{ ...shop, actions: [] }]).includes('extension_action'));
    assert.ok(types([shop]).includes('extension_action'));
    assert.ok(!availableTriggerTypes([]).includes('extension_event'));
    assert.ok(availableTriggerTypes([shop]).includes('extension_event'));
    // An automation that already starts with one keeps it.
    assert.ok(
        availableTriggerTypes([], 'extension_event').includes(
            'extension_event',
        ),
    );
});

// The manifest's labels carry the extension's name ("WooCommerce: order
// created"); the panel shows it once.
const woo: ExtensionPoints = {
    ...shop,
    icon_svg: '<svg/>',
    triggers: [
        {
            ...shop.triggers[0]!,
            id: 'order_created',
            label: 'WooCommerce: sipariş oluşturuldu',
            params: [],
            variables: [
                { key: 'order_number', label: 'Sipariş numarası' },
                { key: 'first_name', label: 'Ad' },
            ],
        },
        shop.triggers[0]!,
    ],
    actions: [{ ...shop.actions[0]!, label: 'woocommerce: add order note' }],
};

test('extension points are named once, the extension first', () => {
    const ev = woo.triggers[0]!;
    assert.equal(pointName(woo, ev.label), 'sipariş oluşturuldu');
    assert.equal(pointName(woo, ev.label, true), 'Sipariş oluşturuldu');
    assert.equal(pointTitle(woo, ev), 'WooCommerce: Sipariş oluşturuldu');
    // The key as prefix, in any case, is dropped too.
    assert.equal(
        pointTitle(woo, woo.actions[0]!),
        'WooCommerce: Add order note',
    );
    // A label without a prefix stays as it is.
    assert.equal(
        pointTitle(woo, woo.triggers[1]!),
        'WooCommerce: Order status changed',
    );
    // A label that is only the prefix is kept rather than emptied.
    assert.equal(pointName(woo, 'WooCommerce:'), 'WooCommerce:');
    assert.equal(
        triggerTitle(
            'extension_event',
            { extension: 'woocommerce', event: 'order_created' },
            t,
            [woo],
        ),
        'WooCommerce: Sipariş oluşturuldu',
    );
    assert.equal(
        triggerTitle(
            'extension_event',
            { extension: 'woocommerce', event: 'gone' },
            t,
            [woo],
        ),
        'woocommerce: gone',
    );
    assert.equal(
        triggerTitle('tag_added', {}, t, [woo]),
        'automations.triggers.tag_added.label',
    );
    assert.equal(
        describeTrigger(
            'extension_event',
            { extension: 'woocommerce', event: 'order_created' },
            tv,
            { extensions: [woo] },
        ),
        'automations.summary.extensionEvent(WooCommerce|sipariş oluşturuldu)',
    );
});

test('the trigger picker groups built-in triggers, then each extension', () => {
    const groups = triggerGroups([woo, { ...shop, triggers: [] }]);
    assert.equal(groups.length, 2);
    const [builtin, ext] = groups;
    assert.ok(
        builtin!.kind === 'builtin' &&
            !builtin!.types.includes('extension_event') &&
            builtin!.types.includes('message_received'),
    );
    assert.ok(
        ext!.kind === 'extension' &&
            ext!.ext.extension === 'woocommerce' &&
            ext!.events.length === 2,
    );
    assert.equal(triggerGroups(undefined).length, 1);
    assert.equal(extensionIconSvg('woocommerce', [woo]), '<svg/>');
    assert.equal(extensionIconSvg('other', [woo]), undefined);
});

test('event values are offered for every text of an extension event', () => {
    const trig = { extension: 'woocommerce', event: 'order_created' };
    assert.deepEqual(
        eventVariablesOf('extension_event', trig, [woo]).map((v) => v.key),
        ['order_number', 'first_name'],
    );
    assert.deepEqual(eventVariablesOf('message_received', trig, [woo]), []);
    assert.deepEqual(eventVariablesOf('extension_event', trig, []), []);
});

test('palette actions are concrete and start with their defaults', () => {
    assert.deepEqual(
        extensionActions([woo]).map((a) => a.key),
        ['woocommerce/add_order_note'],
    );
    const s = newExtensionAction('woocommerce/add_order_note', [woo]);
    assert.equal(s.type, 'extension_action');
    assert.equal(s.extension, 'woocommerce');
    assert.equal(s.action, 'add_order_note');
    assert.deepEqual(s.params, {});
    const withDefault = newExtensionAction('woocommerce/add_order_note', [
        {
            ...woo,
            actions: [
                {
                    ...woo.actions[0]!,
                    params: [
                        { ...woo.actions[0]!.params[1]!, default: 'completed' },
                    ],
                },
            ],
        },
    ]);
    assert.deepEqual(withDefault.params, { status: 'completed' });
});

test('AI and HTTP steps are locked while their extension is not active', () => {
    assert.equal(stepExtension('ai_auto_reply'), 'ai-agents');
    assert.equal(stepExtension('handoff_to_ai'), 'ai-agents');
    assert.equal(stepExtension('http_request'), 'webhooks');
    assert.equal(stepExtension('add_tag'), null);
    const states = { 'ai-agents': 'not_installed', webhooks: 'active' };
    assert.equal(lockedStep('ai_generate_message', states), 'ai-agents');
    assert.equal(lockedStep('http_request', states), null);
    assert.equal(
        lockedStep('http_request', { webhooks: 'paused' }),
        'webhooks',
    );
    assert.equal(lockedStep('add_tag', states), null);
    assert.equal(lockedStep('ai_auto_reply', undefined), null);
});

test('a working-hours condition keeps its hours and needs valid ones', () => {
    const value = '{"mon":[{"start":"09:00","end":"18:00"}]}';
    const raw = {
        id: 'c1',
        type: 'condition',
        if: { field: 'message.outside_hours', operator: 'is_true', value },
    };
    const s = stepFromApi(raw, 'c1');
    assert.deepEqual(stepToApi(s).if, raw.if);
    assert.deepEqual(fields(s), []);
    assert.deepEqual(fields({ ...s, if: { ...s.if!, value: '{}' } }), [
        'if.value',
    ]);
    // The hours themselves are not part of the one-line summary.
    assert.ok(!summarizeStep(s, t).includes('09:00'));
});

test('a placeholder no run fills in is a problem', () => {
    const reply = (text: string) => ({ ...newStep('reply'), text });
    assert.deepEqual(fields(reply('Hi {{first_name}} {{attr:city}}')), []);
    assert.deepEqual(fields(reply('Hi {{contact.name}}')), ['text']);
    assert.equal(
        unknownPlaceholder('{{ name }} {{firstname}}'),
        '{{firstname}}',
    );
});

test('a fixed answer to any message waits an hour per person', () => {
    const reply = { type: 'reply', text: 'Hi' } as const;
    const branch = (field: string, then: unknown[]) =>
        ({
            type: 'condition',
            if: { field, operator: 'is_true' },
            then,
        }) as unknown as AutomationStep;
    const any = (...steps: AutomationStep[]) =>
        suggestedCooldown('message_received', 'any', steps);
    assert.equal(any(reply), 3600);
    assert.equal(any({ type: 'add_tag', tag: 'a' }), 0);
    assert.equal(any(branch('message.outside_hours', [reply])), 3600);
    // What the message says chooses the answer.
    assert.equal(any(branch('message.body', [reply])), 0);
    assert.equal(any(branch('var.intent', [reply])), 0);
    // The AI answers every message anew.
    assert.equal(any(reply, { type: 'ai_auto_reply' }), 0);
    assert.equal(suggestedCooldown('message_received', 'contains', [reply]), 0);
    assert.equal(suggestedCooldown('contact_created', 'any', [reply]), 0);
});

test('the insert menu names every value', () => {
    for (const p of PLACEHOLDERS)
        assert.doesNotMatch(placeholderLabel(p, en), /[{}]|automations\./, p);
    assert.equal(placeholderLabel('{{name}}', en), 'Customer’s name');
    assert.equal(placeholderLabel('{{var2}}', en), 'Variable 2');
});

test('conditions about the message come first', () => {
    assert.deepEqual(
        CONDITION_FIELDS.slice(0, 3).map((f) => f.value),
        ['message.body', 'message.outside_hours', 'message.type'],
    );
});
