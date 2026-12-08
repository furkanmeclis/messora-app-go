import { activeBody, canEnable } from '@/features/automations/api';
import {
    runReason,
    stepLabel,
    stepText,
    triggerDetail,
} from '@/features/automations/format';
import {
    buildFlow,
    edgePath,
    formatSeconds,
    NODE_WIDTH,
    outline,
    stepDetail,
    TRIGGER_ID,
    type Step,
} from '@/features/automations/graph';
import { runLook } from '@/features/automations/look';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const t = createTranslator(dictionaries.en, 'en');

const steps: Step[] = [
    { id: 'a', type: 'reply', text: 'Hello  {{first_name}}' },
    {
        id: 'c',
        type: 'condition',
        if: { field: 'message_body', operator: 'contains', value: 'price' },
        then: [{ id: 'y', type: 'add_tag', tag: 'lead' }],
        else: [{ id: 'n', type: 'close_conversation' }],
    },
    { id: 'e', type: 'delay', seconds: 3600 },
];

test('the flow is a tree from the trigger, as the panel builds it', () => {
    const flow = buildFlow(steps, undefined);
    expect(flow.nodes.map((n) => n.id)).toEqual([
        TRIGGER_ID,
        'a',
        'c',
        'y',
        'n',
        'e',
    ]);
    expect(flow.edges).toEqual([
        { source: TRIGGER_ID, target: 'a', output: 'out' },
        { source: 'a', target: 'c', output: 'out' },
        { source: 'c', target: 'y', output: 'yes' },
        { source: 'c', target: 'n', output: 'no' },
        { source: 'c', target: 'e', output: 'next' },
    ]);
});

test('the automatic layout puts branches side by side and next below', () => {
    const flow = buildFlow(steps, undefined);
    const at = (id: string) => flow.nodes.find((n) => n.id === id)!;
    // Top to bottom.
    expect(at('a').y).toBeGreaterThan(at(TRIGGER_ID).y);
    expect(at('c').y).toBeGreaterThan(at('a').y);
    // Yes left of no, on the same row, below the condition.
    expect(at('y').y).toBe(at('n').y);
    expect(at('y').x).toBeLessThan(at('n').x);
    expect(at('y').y).toBeGreaterThan(at('c').y);
    // "next" continues below the branches.
    expect(at('e').y).toBeGreaterThan(at('y').y);
    // Everything is inside the drawing with a margin.
    for (const n of flow.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0);
        expect(n.y).toBeGreaterThanOrEqual(0);
        expect(n.x + n.width).toBeLessThanOrEqual(flow.width);
        expect(n.y + n.height).toBeLessThanOrEqual(flow.height);
    }
});

test('a stored layout wins over the automatic one', () => {
    const flow = buildFlow(steps.slice(0, 1), {
        trigger: { x: 100, y: 100 },
        a: { x: 500, y: 100 },
    });
    const a = flow.nodes.find((n) => n.id === 'a')!;
    const tr = flow.nodes.find((n) => n.id === TRIGGER_ID)!;
    expect(a.x - tr.x).toBe(400);
    expect(a.y).toBe(tr.y);
});

test('steps without ids get positional ids; outline matches the canvas', () => {
    const anon: Step[] = [
        { type: 'reply', text: 'x' },
        { type: 'condition', then: [{ type: 'add_tag', tag: 't' }] },
    ];
    const ids = buildFlow(anon, undefined).nodes.map((n) => n.id);
    expect(ids).toEqual([TRIGGER_ID, 's0', 's1', 's1t0']);
    const o = outline(anon);
    expect(o.map((i) => [i.id, i.depth, i.branch])).toEqual([
        ['s0', 0, undefined],
        ['s1', 0, undefined],
        ['s1t0', 1, 'yes'],
    ]);
});

test('connectors leave a condition from its yes and no thirds', () => {
    const flow = buildFlow(steps, undefined);
    const at = (id: string) => flow.nodes.find((n) => n.id === id)!;
    const yes = edgePath(at('c'), at('y'), 'yes');
    const no = edgePath(at('c'), at('n'), 'no');
    expect(yes.d.startsWith(`M${at('c').x + NODE_WIDTH / 4},`)).toBe(true);
    expect(no.d.startsWith(`M${at('c').x + (NODE_WIDTH * 3) / 4},`)).toBe(true);
});

test('step details, labels and counts', () => {
    expect(stepDetail(steps[0]!)).toBe('Hello {{first_name}}');
    const says = (field: string, operator: string, value?: unknown) =>
        stepText(
            t,
            { type: 'condition', if: { field, operator, value } },
            'en',
        );
    expect(says('message.body', 'contains', 'price')).toBe(
        'Message text contains price',
    );
    expect(says('contact.tag', 'not_equals', 'vip')).toBe(
        'Contact tags does not have the tag vip',
    );
    expect(says('contact.var2', 'is_set')).toBe('Contact var2 is set');
    expect(says('brand.new', 'odd', 1)).toBe('brand.new odd 1');
    expect(stepText(t, { type: 'delay', seconds: 7200 }, 'de-DE')).toBe(
        '2 Std.',
    );
    expect(
        stepDetail({
            type: 'send_template',
            template: { name: 'promo', language: 'tr' },
        }),
    ).toBe('promo (tr)');
    expect(stepLabel(t, 'add_tag')).toBe('Add tag');
    expect(stepLabel(t, 'brand_new')).toBe('Step (brand_new)');
    expect(formatSeconds(3600, 'en')).toBe('1 h');
    expect(formatSeconds(90061, 'tr')).toBe('1 g 1 sa');
    expect(formatSeconds(45, 'en')).toBe('45 s');
});

test('trigger details', () => {
    expect(
        triggerDetail(
            t,
            {
                trigger_type: 'message_received',
                trigger: { match: 'contains', keywords: ['kargo', 'sipariş'] },
            },
            'en',
        ),
    ).toBe('Contains: kargo, sipariş');
    expect(
        triggerDetail(t, { trigger_type: 'window_closing', trigger: {} }, 'en'),
    ).toBe('1 h before it closes');
    expect(
        triggerDetail(t, { trigger_type: 'new_contact', trigger: {} }, 'en'),
    ).toBe('');
});

test('toggle body, setup rule, run tones and reasons', () => {
    expect(activeBody(true)).toEqual({ active: true });
    expect(activeBody(false)).toEqual({ active: false });
    expect(canEnable({ setup: [] })).toBe(true);
    expect(
        canEnable({ setup: [{ step_id: 's', field: 'template', label: 'x' }] }),
    ).toBe(false);
    expect(runLook('failed').tone).toBe('danger');
    expect(runLook('completed').tone).toBe('success');
    expect(runReason(t, { error_code: 'ai_error', error: 'raw' })).toBe(
        'The AI request failed.',
    );
    expect(runReason(t, { error_code: 'new_code', error: 'raw' })).toBe('raw');
});

test('extension triggers and steps name the extension and its event or action', () => {
    expect(
        triggerDetail(
            t,
            {
                trigger_type: 'extension_event',
                trigger: { extension: 'woocommerce', event: 'order_created' },
            },
            'en',
        ),
    ).toBe('woocommerce · order_created');
    expect(stepLabel(t, 'extension_action')).toBe('Extension action');
    expect(
        stepText(
            t,
            {
                type: 'extension_action',
                extension: 'woocommerce',
                action: 'add_order_note',
            },
            'en',
        ),
    ).toBe('woocommerce · add_order_note');
});
