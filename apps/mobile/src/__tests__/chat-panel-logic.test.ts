import {
    dockLift,
    gridColumns,
    panelHeight,
} from '@/features/inbox/chat/dock-logic';
import {
    addRecentEmoji,
    EMOJI_GROUPS,
    emojisOf,
    MAX_RECENT,
} from '@/features/inbox/chat/emojis';
import {
    BAR,
    holdLayout,
    holdTarget,
    reactionChoices,
} from '@/features/inbox/chat/hold-logic';
import { linkHost, linkPicture } from '@/features/inbox/chat/link-card-logic';
import { isLong, leastLines } from '@/features/inbox/chat/long-text';
import {
    contactFields,
    prefill,
    stepValue,
    templateSteps,
    withStepValue,
} from '@/features/inbox/template-fields';
import { fieldErrors, templateParams } from '@/features/inbox/template-params';
import { slotsOf } from '@/features/inbox/templates';

describe('the composer on the keyboard or the panel', () => {
    test('swapping one for the other moves nothing', () => {
        const bottom = 34;
        const h = panelHeight(336, 844, bottom);
        expect(h).toBe(336);
        // The keyboard alone, both while it leaves, the panel alone.
        const up = dockLift(336, 1, 0, bottom);
        expect(dockLift(336, 1, h - bottom, bottom)).toBe(up);
        expect(dockLift(120, 120 / 336, h - bottom, bottom)).toBe(up);
        expect(dockLift(0, 0, h - bottom, bottom)).toBe(up);
        expect(dockLift(0, 0, 0, bottom)).toBe(0);
    });

    test('the panel stays usable on every screen', () => {
        // No keyboard seen yet.
        expect(panelHeight(0, 844, 34)).toBe(334);
        // Landscape: a keyboard may be tall, the panel still fits.
        expect(panelHeight(0, 390, 21)).toBe(260);
        expect(panelHeight(500, 667, 0)).toBe(400);
    });

    test('fewer icons in a row with large text', () => {
        expect(gridColumns(390, 1)).toBe(4);
        expect(gridColumns(390, 1.6)).toBe(3);
        expect(gridColumns(820, 1)).toBe(6);
    });
});

describe('the long-press menu', () => {
    const screen = { width: 390, height: 844, top: 59, bottom: 34 };
    const base = {
        screen,
        outbound: false,
        choices: 7,
        rows: 4,
        rowHeight: 46,
    };

    test('a message in the middle stays where it is', () => {
        const l = holdLayout({
            ...base,
            rect: { x: 12, y: 300, width: 200, height: 60 },
        });
        expect(l.bubble).toEqual({ x: 12, y: 300, width: 200, height: 60 });
        expect(l.bar!.y + BAR.height).toBeLessThan(300);
        expect(l.menu.y).toBe(368);
    });

    test('at the edges everything moves onto the screen', () => {
        for (const y of [-40, 20, 780, 840]) {
            const l = holdLayout({
                ...base,
                outbound: true,
                rect: { x: 170, y, width: 208, height: 60 },
            });
            expect(l.bar!.y).toBeGreaterThanOrEqual(screen.top);
            expect(l.menu.y + l.menu.height).toBeLessThanOrEqual(
                844 - screen.bottom,
            );
            expect(l.menu.x + l.menu.width).toBeLessThanOrEqual(378);
            expect(l.bar!.x).toBeGreaterThanOrEqual(12);
        }
    });

    test('a very long message is cut, the menu is not', () => {
        const l = holdLayout({
            ...base,
            rect: { x: 12, y: -900, width: 300, height: 1800 },
        });
        expect(l.menu.height).toBe(184);
        expect(l.bubble.height).toBeLessThan(600);
        expect(l.menu.y + l.menu.height).toBeLessThanOrEqual(
            844 - screen.bottom,
        );
    });

    test('the finger chooses what is under it', () => {
        const l = holdLayout({
            ...base,
            rect: { x: 12, y: 300, width: 200, height: 60 },
        });
        const bar = l.bar!;
        const slot = (bar.width - BAR.padding * 2) / 7;
        expect(
            holdTarget(l, 7, bar.x + BAR.padding + slot * 2.5, bar.y + 20),
        ).toEqual({ kind: 'reaction', index: 2 });
        expect(
            holdTarget(l, 7, bar.x + bar.width - BAR.padding - 2, bar.y - 10),
        ).toEqual({ kind: 'reaction', index: 6 });
        expect(holdTarget(l, 7, l.menu.x + 20, l.menu.y + 46 * 3 + 5)).toEqual({
            kind: 'action',
            index: 3,
        });
        expect(holdTarget(l, 7, 30, 320)).toBeNull();
        expect(holdTarget(l, 7, 380, l.menu.y + 10)).toBeNull();
    });

    test('our own reaction is always among the six', () => {
        expect(reactionChoices('')).toHaveLength(6);
        expect(reactionChoices('👍')).toEqual(reactionChoices(''));
        expect(reactionChoices('🎉')).toContain('🎉');
        expect(reactionChoices('🎉')).toHaveLength(6);
    });

    test('every emoji is one the API takes, once', () => {
        const all = EMOJI_GROUPS.flatMap((g) => emojisOf(g));
        expect(new Set(all).size).toBe(all.length);
        for (const e of all) expect(e.length > 0 && e.length <= 16).toBe(true);
        let list: string[] = [];
        for (const e of all) list = addRecentEmoji(list, e);
        expect(list).toHaveLength(MAX_RECENT);
        expect(addRecentEmoji(['a', 'b'], 'b')).toEqual(['b', 'a']);
    });
});

describe('long messages', () => {
    test('only clearly long texts are cut', () => {
        expect(isLong('Merhaba', 290, 17)).toBe(false);
        expect(isLong('a '.repeat(150), 290, 17)).toBe(false);
        // A signed link without a single space.
        expect(
            isLong(`https://files.example.com/${'x'.repeat(900)}`, 290, 17),
        ).toBe(true);
        expect(isLong(Array(20).fill('satır').join('\n'), 290, 17)).toBe(true);
    });
    test('the estimate never exceeds what a narrow letter needs', () => {
        expect(leastLines('iiii', 290, 17)).toBe(1);
        expect(leastLines('a\n\nb', 290, 17)).toBe(3);
    });
});

describe('link cards', () => {
    test('the host is short', () => {
        expect(linkHost('https://www.Shop.example.com:443/a?b')).toBe(
            'shop.example.com',
        );
        expect(linkHost('nothing')).toBe('');
    });
    test('the picture has its size before it loads', () => {
        const img = (width: number, height: number) => ({
            id: 'i',
            width,
            height,
        });
        expect(linkPicture(img(1200, 630), 290)).toEqual({
            kind: 'wide',
            width: 290,
            height: 152,
        });
        // Extremes are kept within limits.
        expect(linkPicture(img(1200, 100), 290)!.height).toBe(132);
        expect(linkPicture(img(120, 120), 290)!.kind).toBe('side');
        expect(linkPicture(img(600, 1200), 290)!.kind).toBe('side');
        expect(linkPicture(undefined, 290)).toBeNull();
    });
});

describe('a template’s values from the customer', () => {
    const contact = {
        name: 'Ayşe Yılmaz',
        phone: '+905321234567',
        email: 'ayse@example.com',
        var1: 'Gold',
        attributes: { city: 'İstanbul', note: 'iki\nsatır' },
    };
    const tpl = (text: string, extra: object = {}) =>
        ({
            id: 't',
            name: 'order',
            language: 'tr',
            category: 'UTILITY',
            components: [{ type: 'BODY', text }],
            ...extra,
        }) as never;

    test('only fields with a value, cleaned for Meta', () => {
        expect(contactFields(contact).map((f) => [f.key, f.value])).toEqual([
            ['first_name', 'Ayşe'],
            ['name', 'Ayşe Yılmaz'],
            ['phone', '+905321234567'],
            ['email', 'ayse@example.com'],
            ['var1', 'Gold'],
            ['city', 'İstanbul'],
            ['note', 'iki satır'],
        ]);
        // A number is not a name.
        expect(
            contactFields({
                name: '+90 532 123 45 67',
                phone: '+905321234567',
            }).map((f) => f.key),
        ).toEqual(['phone']);
        expect(contactFields(null)).toEqual([]);
    });

    test('greetings and named values fill themselves, the rest does not', () => {
        const fields = contactFields(contact);
        expect(
            prefill(tpl('Merhaba {{1}}, {{2}} kargoda.'), fields).body,
        ).toEqual({ '1': 'Ayşe' });
        expect(
            prefill(tpl('Sayın *{{1}}*, hoş geldiniz.'), fields).body,
        ).toEqual({ '1': 'Ayşe Yılmaz' });
        expect(prefill(tpl('Sipariş {{1}} hazır.'), fields).body).toEqual({});
        expect(
            prefill(
                tpl('{{first_name}} {{city}} {{order}}', {
                    parameter_format: 'NAMED',
                }),
                fields,
            ).body,
        ).toEqual({ first_name: 'Ayşe', city: 'İstanbul' });
    });

    test('one step per value, in reading order, with the words around it', () => {
        const t = tpl('', {
            components: [
                { type: 'HEADER', format: 'TEXT', text: 'Order {{1}}' },
                {
                    type: 'BODY',
                    text: 'Hi {{1}},\nyour parcel arrives {{2}} at noon.',
                },
                {
                    type: 'BUTTONS',
                    buttons: [
                        {
                            type: 'URL',
                            text: 'Track',
                            url: 'https://x.example/{{1}}',
                        },
                    ],
                },
            ],
        });
        const slots = slotsOf(t);
        const steps = templateSteps(t, slots);
        expect(steps.map((s) => s.key)).toEqual([
            'header.1',
            'body.1',
            'body.2',
            'button.0',
        ]);
        expect(steps[2]!.context).toBe('your parcel arrives {{2}} at noon.');
        let v = prefill(t, contactFields(contact));
        expect(Object.keys(fieldErrors(slots, v))).toEqual([
            'header.1',
            'body.2',
            'button.0',
        ]);
        for (const [i, value] of [
            [0, '42'],
            [2, 'tomorrow'],
            [3, 'abc'],
        ] as const)
            v = withStepValue(steps[i]!, v, value);
        expect(steps.map((s) => stepValue(s, v))).toEqual([
            '42',
            'Ayşe',
            'tomorrow',
            'abc',
        ]);
        expect(fieldErrors(slots, v)).toEqual({});
        expect(templateParams(t, v)).toEqual({
            header: ['42'],
            body: ['Ayşe', 'tomorrow'],
            buttons: ['abc'],
        });
    });
});
