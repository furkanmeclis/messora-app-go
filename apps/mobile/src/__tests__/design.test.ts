import { AA, contrast, parseHex, withAccent } from '@/design/color';
import { layoutFor } from '@/design/layout';
import { palettes, type ColorScheme } from '@/design/tokens';
import type { TextStyle } from 'react-native';

describe('palette contrast (WCAG AA)', () => {
    const pairs: [string, string, number][] = [
        ['text', 'background', AA],
        ['text', 'surface', AA],
        ['textMuted', 'background', AA],
        ['textMuted', 'surface', AA],
        ['onPrimary', 'primary', AA],
        ['onPrimarySoft', 'primarySoft', AA],
        ['onSuccess', 'success', AA],
        ['onWarning', 'warning', AA],
        ['onDanger', 'danger', AA],
        ['onAi', 'ai', AA],
        ['primary', 'background', 3],
        ['danger', 'background', 3],
        ['text', 'sheet', AA],
        ['textMuted', 'sheet', AA],
        ['text', 'sheetCard', AA],
        ['textMuted', 'sheetCard', AA],
        ['danger', 'sheet', AA],
        ['danger', 'sheetCard', AA],
        ['text', 'field', AA],
        ['placeholder', 'field', AA],
        ['fieldBorder', 'field', 3],
        ['fieldBorder', 'sheet', 3],
        ['fieldBorder', 'sheetCard', 3],
        ['text', 'dangerSoft', AA],
        ['danger', 'dangerSoft', 3],
        ['onSuccessSoft', 'successSoft', AA],
        ['onWarningSoft', 'warningSoft', AA],
        ['onDangerSoft', 'dangerSoft', AA],
    ];
    for (const scheme of ['light', 'dark'] as ColorScheme[]) {
        it.each(pairs)(`${scheme}: %s on %s`, (fg, bg, min) => {
            const p = palettes[scheme] as Record<string, string>;
            expect(contrast(p[fg]!, p[bg]!)).toBeGreaterThanOrEqual(min);
        });
    }
});

describe('colour helpers', () => {
    it('parses hex forms and rejects others', () => {
        expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
        expect(parseHex('#3B4CCA')?.b).toBe(0xca);
        expect(parseHex('#3B4CCA80')?.a).toBeCloseTo(0.5, 1);
        expect(parseHex('red')).toBeNull();
        expect(parseHex('#12345')).toBeNull();
    });

    it('contrast is symmetric and bounded', () => {
        expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
        expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 0);
        expect(contrast('#777777', '#777777')).toBe(1);
    });
});

describe('workspace accent', () => {
    it('keeps the Messora palette without an accent or with an invalid one', () => {
        expect(withAccent(palettes.light, null, 'light')).toBe(palettes.light);
        expect(withAccent(palettes.light, 'teal', 'light')).toBe(
            palettes.light,
        );
    });

    it.each(['#0F766E', '#FACC15', '#111111', '#FFFFFF', '#E11D48'])(
        'applies %s with readable text in both schemes',
        (accent) => {
            for (const scheme of ['light', 'dark'] as ColorScheme[]) {
                const p = withAccent(palettes[scheme], accent, scheme);
                expect(contrast(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(
                    AA,
                );
                expect(
                    contrast(p.primary, p.background),
                ).toBeGreaterThanOrEqual(3);
                expect(
                    contrast(p.onPrimarySoft, p.primarySoft),
                ).toBeGreaterThanOrEqual(AA);
            }
        },
    );
});

describe('layout breakpoints', () => {
    it('phones in portrait use the tab bar without a split', () => {
        const l = layoutFor(390, 844);
        expect(l).toMatchObject({
            size: 'compact',
            navigation: 'tabs',
            split: false,
        });
    });

    it('phones in landscape keep the tab bar but split lists', () => {
        const l = layoutFor(844, 390);
        expect(l).toMatchObject({
            navigation: 'tabs',
            split: true,
            landscape: true,
        });
    });

    it('small tablets get a rail and a split view', () => {
        expect(layoutFor(768, 1024)).toMatchObject({
            size: 'medium',
            navigation: 'rail',
            split: true,
        });
    });

    it('large tablets get the sidebar', () => {
        const l = layoutFor(1194, 834);
        expect(l).toMatchObject({
            size: 'expanded',
            navigation: 'sidebar',
            split: true,
        });
        expect(l.listWidth).toBeGreaterThanOrEqual(300);
        expect(l.listWidth).toBeLessThanOrEqual(420);
    });
});

describe('system type scale', () => {
    function scaleFor(os: 'ios' | 'android') {
        let scale: Record<string, TextStyle> = {};
        jest.isolateModules(() => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { Platform } = require('react-native');
            const was = Platform.OS;
            Platform.OS = os;
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            scale = require('@/ui/kit/type').systemType;
            Platform.OS = was;
        });
        return scale;
    }

    it('turns off the font padding on Android only', () => {
        for (const style of Object.values(scaleFor('android')))
            expect(style.includeFontPadding).toBe(false);
        for (const style of Object.values(scaleFor('ios')))
            expect(style.includeFontPadding).toBeUndefined();
    });

    it('leaves every line room for its text, accents included', () => {
        for (const os of ['ios', 'android'] as const)
            for (const style of Object.values(scaleFor(os)))
                expect(style.lineHeight).toBeGreaterThanOrEqual(
                    (style.fontSize ?? 0) * 1.18,
                );
    });
});
