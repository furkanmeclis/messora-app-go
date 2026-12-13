// The widget layouts run in the widget extension's own runtime, where only
// @expo/ui's components and modifiers exist as globals (and on Android only
// a subset). This evaluates each layout as that runtime does, with stub
// globals, for every family and state, and checks it uses nothing else.
import { createWidget } from 'expo-widgets';

import { initialCampaign, initialInbox } from '@/widgets/initial-props';
import { buildSnapshot, type SnapshotInput } from '@/widgets/snapshot';
import type { WidgetImages } from '@/widgets/types';

type Node = { type: unknown; props: Record<string, unknown> };

const ANDROID_COMPONENTS = new Set([
    'Box',
    'Button',
    'Checkbox',
    'CircularProgressIndicator',
    'Column',
    'ElevatedButton',
    'FilledTonalButton',
    'Image',
    'LazyColumn',
    'LinearProgressIndicator',
    'LoadingIndicator',
    'OutlinedButton',
    'RadioButton',
    'Row',
    'Spacer',
    'Switch',
    'Text',
    'TextButton',
]);
const ANDROID_MODIFIERS = new Set([
    'background',
    'cornerRadius',
    'fillMaxHeight',
    'fillMaxSize',
    'fillMaxWidth',
    'height',
    'padding',
    'paddingAll',
    'size',
    'width',
    'wrapContentHeight',
    'wrapContentWidth',
]);
// expo-widgets' iOS ViewRenderer.
const IOS_COMPONENTS = new Set([
    'Text',
    'HStack',
    'VStack',
    'ZStack',
    'Overlay',
    'Background',
    'Mask',
    'Rectangle',
    'RoundedRectangle',
    'Capsule',
    'Circle',
    'Image',
    'AccessoryWidgetBackground',
    'Divider',
    'Ellipse',
    'Label',
    'ProgressView',
    'Spacer',
    'UnevenRoundedRectangle',
    'Gauge',
    'Chart',
    'Button',
    'Link',
]);

/** Evaluates a serialized layout with stub globals; records what it uses. */
function evaluate(layout: string) {
    const components = new Set<string>();
    const modifiers = new Set<string>();
    const scope = new Proxy(
        {},
        {
            has: (_t, name) =>
                typeof name === 'string' && !(name in globalThis),
            get: (_t, name) => {
                if (name === Symbol.unscopables) return undefined;
                const n = String(name);
                if (n === '_jsx' || n === '_jsxs')
                    return (type: unknown, props: Record<string, unknown>) => ({
                        type,
                        props,
                    });
                if (n === 'shapes')
                    return new Proxy(
                        {},
                        {
                            get: (_s, shape) => () => ({
                                shape: String(shape),
                            }),
                        },
                    );
                if (/^[A-Z]/.test(n)) {
                    components.add(n);
                    return n;
                }
                return (...args: unknown[]) => {
                    modifiers.add(n);
                    return { modifier: n, args };
                };
            },
        },
    );
    const fn = new Function('scope', `with (scope) { return (${layout}); }`)(
        scope,
    ) as (props: unknown, env: unknown) => unknown;
    return { fn, components, modifiers };
}

/** Renders function components and walks every element. */
function walk(node: unknown, seen: Set<string>): void {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, seen));
    if (!node || typeof node !== 'object') return;
    const el = node as Node;
    if (typeof el.type === 'function') {
        return walk((el.type as (p: unknown) => unknown)(el.props), seen);
    }
    if (typeof el.type === 'string') seen.add(el.type);
    for (const v of Object.values(el.props ?? {})) {
        if (v && typeof v === 'object') walk(v, seen);
    }
}

function layoutOf(file: string): string {
    (createWidget as jest.Mock).mockClear();
    jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require(file);
    });
    const layout = (createWidget as jest.Mock).mock.calls[0]?.[1];
    expect(typeof layout).toBe('string');
    expect(layout).not.toMatch(
        /_objectSpread|_slicedToArray|_extends|require\(/,
    );
    return layout as string;
}

const img = Object.fromEntries(
    [
        'markLight',
        'markDark',
        'markMono',
        'lockLight',
        'lockDark',
        'eyeOffLight',
        'eyeOffDark',
        'warningLight',
        'warningDark',
        'megaphoneLight',
        'megaphoneDark',
    ].map((k) => [k, `file:///group/${k}.png`]),
) as WidgetImages;

const base: SnapshotInput = {
    status: 'ok',
    summary: {
        generated_at: '2026-12-11T11:59:00Z',
        inbox: {
            unread: 5,
            unassigned: 2,
            assigned_to_me: 3,
            conversations: [1, 2, 3].map((i) => ({
                id: `c${i}`,
                contact_name: `Kişi ${i}`,
                preview: 'Merhaba',
                last_message_type: 'text',
                outbound: false,
                last_message_at: '2026-12-11T11:32:00Z',
                unread: i === 1,
            })),
        },
        campaign: {
            id: 'k1',
            name: 'Kasım',
            status: 'running',
            recipients: 100,
            sent: 90,
            delivered: 80,
            read: 50,
            replied: 5,
            started_at: '2026-12-11T06:00:00Z',
        },
    },
    locale: 'tr',
    workspace: { name: 'Acme', tenantId: 't1' },
    showContent: true,
    appLock: false,
    now: Date.parse('2026-12-11T12:00:00Z'),
    img,
};

const variants: SnapshotInput[] = [
    base,
    { ...base, showContent: false },
    { ...base, appLock: true },
    { ...base, status: 'signedOut', summary: null, workspace: null },
    { ...base, status: 'error', summary: null },
    { ...base, status: 'placeholder', summary: null },
    { ...base, summary: { ...base.summary!, inbox: null, campaign: null } },
    {
        ...base,
        summary: {
            ...base.summary!,
            inbox: { ...base.summary!.inbox!, conversations: [] },
        },
    },
];

const snapshots = variants.flatMap((v) => {
    const s = buildSnapshot(v);
    return [s, { ...s, inbox: { ...s.inbox, stale: true } }];
});

describe.each(['light', 'dark'])('widget layouts (%s)', (colorScheme) => {
    it('iOS inbox uses only widget views in every family and state', () => {
        const { fn, components } = evaluate(
            layoutOf('@/widgets/inbox-widget.ios'),
        );
        const seen = new Set<string>();
        for (const family of [
            'systemSmall',
            'systemMedium',
            'systemLarge',
            'systemExtraLarge',
        ])
            for (const s of [...snapshots.map((x) => x.inbox), initialInbox])
                walk(fn(s, { colorScheme, widgetFamily: family }), seen);
        for (const c of [...components, ...seen])
            expect(IOS_COMPONENTS).toContain(c);
    });

    it('iOS campaign uses only widget views', () => {
        const { fn, components } = evaluate(
            layoutOf('@/widgets/campaign-widget.ios'),
        );
        const seen = new Set<string>();
        for (const family of ['systemSmall', 'systemMedium'])
            for (const s of [
                ...snapshots.map((x) => x.campaign),
                initialCampaign,
            ])
                walk(fn(s, { colorScheme, widgetFamily: family }), seen);
        for (const c of [...components, ...seen])
            expect(IOS_COMPONENTS).toContain(c);
    });

    it('iOS glance uses only widget views', () => {
        const { fn, components } = evaluate(
            layoutOf('@/widgets/glance-widget.ios'),
        );
        const seen = new Set<string>();
        for (const family of [
            'accessoryCircular',
            'accessoryRectangular',
            'accessoryInline',
        ])
            for (const s of snapshots.map((x) => x.glance))
                walk(
                    fn(s, {
                        colorScheme,
                        widgetFamily: family,
                        widgetRenderingMode: 'vibrant',
                    }),
                    seen,
                );
        for (const c of [...components, ...seen])
            expect(IOS_COMPONENTS).toContain(c);
    });

    it.each([
        ['@/widgets/inbox-widget.android', 'inbox'],
        ['@/widgets/campaign-widget.android', 'campaign'],
    ] as const)('%s uses only what Android widgets support', (file, key) => {
        const { fn, components, modifiers } = evaluate(layoutOf(file));
        const seen = new Set<string>();
        for (const s of snapshots) walk(fn(s[key], { colorScheme }), seen);
        for (const c of [...components, ...seen])
            expect(ANDROID_COMPONENTS).toContain(c);
        for (const m of modifiers) expect(ANDROID_MODIFIERS).toContain(m);
    });
});
