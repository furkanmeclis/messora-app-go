import { RNHostView } from '@expo/ui';
import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { contrast, parseHex, withAccent } from '@/design/color';
import { palettes, type ColorScheme } from '@/design/tokens';
import {
    androidSurfaces,
    materialOverrides,
    subtitleLines,
    TRAILING_MAX,
    valuePlacement,
} from '@/ui/kit/android-logic';
import { AndroidFormItem, AndroidFormSection } from '@/ui/kit/form-android';
import { menuGroups } from '@/ui/kit/menu-android';

describe('Android form rows: where the value goes', () => {
    it('keeps a short value beside the title with a capped share', () => {
        expect(valuePlacement('Durum', 'Açık')).toEqual({
            at: 'trailing',
            fraction: 0.44,
        });
        // A one-character value still gets room; a long title keeps most.
        expect(valuePlacement('Derleme', '6')).toEqual({
            at: 'trailing',
            fraction: 0.25,
        });
        const p = valuePlacement('Dil', 'tr');
        expect(p.at === 'trailing' && p.fraction).toBeLessThanOrEqual(0.55);
    });

    it('never lets the value take more than 55% of the row', () => {
        const p = valuePlacement('Ad', 'Kalite ölçülmedi');
        expect(p).toEqual({ at: 'trailing', fraction: 0.55 });
    });

    it('moves long, multi-line and crowded values under the title', () => {
        // The device screenshots' cases.
        expect(valuePlacement('E-posta', 'gamefurkanmeclis@gmail.com').at).toBe(
            'subtitle',
        );
        expect(
            valuePlacement(
                'Çalışma zamanı',
                'efeff3382262e40056ad3c1036126f56511d02d3',
            ).at,
        ).toBe('subtitle');
        expect(
            valuePlacement('24 saatlik pencere', 'Açık, 17 sa 56 dk kaldı').at,
        ).toBe('subtitle');
        expect(valuePlacement('Numara', 'İş\n+1 555 638 0334').at).toBe(
            'subtitle',
        );
        expect(valuePlacement('A', 'x'.repeat(TRAILING_MAX + 1)).at).toBe(
            'subtitle',
        );
        expect(valuePlacement('A', 'x'.repeat(TRAILING_MAX)).at).toBe(
            'trailing',
        );
    });

    it('keeps addresses on one line and lets words and hashes wrap', () => {
        expect(subtitleLines('furkanmeclis@easytradetr.com')).toBe(1);
        expect(subtitleLines('https://messora.tech/x')).toBe(1);
        expect(subtitleLines('Owner')).toBeUndefined();
        expect(subtitleLines('Sahip · iki kelime')).toBeUndefined();
        expect(
            subtitleLines('efeff3382262e40056ad3c1036126f5'),
        ).toBeUndefined();
    });

    it('renders a long value as the supporting text, a short one trailing', async () => {
        /** The texts in each slot of the Compose ListItem. */
        const slots = () =>
            Object.fromEntries(
                screen.container
                    .queryAll((n) => typeof n.props.slotName === 'string')
                    .map((slot) => [
                        slot.props.slotName as string,
                        slot
                            .queryAll((n) => typeof n.props.text === 'string')
                            .map((n) => ({
                                text: n.props.text as string,
                                maxLines: n.props.maxLines as
                                    number | undefined,
                            })),
                    ]),
            );
        await render(
            <AndroidFormItem
                title="E-posta"
                trailing="gamefurkanmeclis@gmail.com"
            />,
        );
        let s = slots();
        expect(
            Object.values(s)
                .flat()
                .map((x) => x.text),
        ).toEqual(
            expect.arrayContaining(['E-posta', 'gamefurkanmeclis@gmail.com']),
        );
        const value = Object.entries(s).find(([, xs]) =>
            xs.some((x) => x.text === 'gamefurkanmeclis@gmail.com'),
        );
        expect(value?.[0]).toMatch(/supporting/i);
        // An email ellipsizes on one line instead of breaking mid-word.
        expect(value?.[1][0]?.maxLines).toBe(1);

        await render(<AndroidFormItem title="Durum" trailing="Açık" />);
        s = slots();
        const short = Object.entries(s).find(([, xs]) =>
            xs.some((x) => x.text === 'Açık'),
        );
        expect(short?.[0]).toMatch(/trailing/i);
        expect(short?.[1][0]?.maxLines).toBe(1);
        // Beside a value the title keeps at most two lines.
        const title = Object.values(s)
            .flat()
            .find((x) => x.text === 'Durum');
        expect(title?.maxLines).toBe(2);
    });
});

describe('Android form section', () => {
    type Mod = { $type: string };
    const mods = (n: { props: { modifiers?: unknown } }) =>
        Array.isArray(n.props.modifiers)
            ? (n.props.modifiers as Mod[]).map((m) => m.$type)
            : [];

    it('draws flat rows: a FormItem pads itself, other rows get the padding', async () => {
        // A screen's wrapper around a FormItem (like settings' InfoRow).
        function Info() {
            return <AndroidFormItem title="Sürüm" trailing="0.1.0" />;
        }
        await render(
            <AndroidFormSection title="Hakkında">
                <Info />
                <RNHostView matchContents>
                    <View testID="rn-row" />
                </RNHostView>
            </AndroidFormSection>,
        );
        const rows = screen.container.queryAll(
            (n) =>
                n.props.contentAlignment === 'centerStart' &&
                Array.isArray(n.props.modifiers),
        );
        expect(rows.map(mods)).toEqual([
            ['fillMaxWidth'],
            ['fillMaxWidth', 'padding'],
        ]);
        // One divider between the two rows.
        expect(
            screen.container.queryAll(
                (n) => typeof n.props.thickness === 'number',
            ),
        ).toHaveLength(1);
        // The React Native row takes the card's width, its own height.
        const [host] = screen.container.queryAll(
            (n) => n.props.matchContentsVertical !== undefined,
        );
        expect(host?.props.matchContentsVertical).toBe(true);
        expect(host?.props.matchContentsHorizontal).toBeFalsy();
    });
});

describe('Android Material palette', () => {
    const accentRoles = [
        'primary',
        'secondary',
        'tertiary',
        'primaryContainer',
        'secondaryContainer',
        'tertiaryContainer',
    ] as const;

    for (const scheme of ['light', 'dark'] as ColorScheme[]) {
        const p = palettes[scheme];
        const m = materialOverrides(p, scheme);

        it(`${scheme}: secondary and tertiary are the brand indigo family`, () => {
            expect(m.primary).toBe(p.primary);
            expect(m.secondary).toBe(p.primary);
            expect(m.tertiary).toBe(p.primary);
            expect(m.secondaryContainer).toBe(p.primarySoft);
            expect(m.tertiaryContainer).toBe(p.primarySoft);
            expect(m.onTertiaryContainer).toBe(p.onPrimarySoft);
        });

        it(`${scheme}: every role is a parseable colour`, () => {
            for (const [role, value] of Object.entries(m)) {
                expect([role, value && parseHex(value) !== null]).toEqual([
                    role,
                    true,
                ]);
            }
            for (const role of accentRoles) expect(m[role]).toBeTruthy();
        });

        it(`${scheme}: text stays readable on its containers`, () => {
            expect(contrast(m.onPrimary!, m.primary!)).toBeGreaterThanOrEqual(
                4.5,
            );
            expect(
                contrast(m.onSecondaryContainer!, m.secondaryContainer!),
            ).toBeGreaterThanOrEqual(4.5);
            const s = androidSurfaces(p, scheme);
            expect(contrast(p.text, s.card)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.text, s.menu)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.textMuted, s.menu)).toBeGreaterThanOrEqual(4.5);
        });

        it(`${scheme}: cards and menus stand apart from the page`, () => {
            const s = androidSurfaces(p, scheme);
            expect(s.card).not.toBe(s.page);
            expect(s.menu).not.toBe(s.page);
        });
    }

    it('follows the workspace accent', () => {
        const p = withAccent(palettes.light, '#0F766E', 'light');
        const m = materialOverrides(p, 'light');
        expect(m.primary).toBe(p.primary);
        expect(m.tertiary).toBe(p.primary);
        expect(m.primary).not.toBe(palettes.light.primary);
    });
});

describe('Android menu groups', () => {
    it('splits inline groups and drops hidden items', () => {
        const groups = menuGroups([
            { id: 'open', title: 'Aç' },
            { id: 'gone', title: 'x', hidden: true },
            {
                id: 'react',
                title: 'Tepki',
                inline: true,
                children: [
                    { id: 'like', title: '👍' },
                    { id: 'love', title: '❤️' },
                ],
            },
            { id: 'delete', title: 'Sil', destructive: true },
        ]);
        expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([
            ['open'],
            ['like', 'love'],
            ['delete'],
        ]);
        expect(new Set(groups.map((g) => g.key)).size).toBe(3);
    });
});
