import type { ColorScheme } from '@/design/tokens';

/**
 * One colour per compared campaign or label, in the order of the panel and
 * the PDF. Lines also differ in their dashes, and every number stands beside
 * its name, so nothing depends on telling the colours apart.
 */
const COLORS: Record<ColorScheme, readonly string[]> = {
    light: [
        '#656CEA',
        '#00A787',
        '#E69812',
        '#F6726A',
        '#A74CF4',
        '#00A0C2',
        '#E0459F',
        '#5A5C65',
    ],
    dark: [
        '#7D87FE',
        '#2FC4A2',
        '#F0B13F',
        '#FF8F86',
        '#B974FF',
        '#22BBDD',
        '#F067B4',
        '#A2A4AC',
    ],
};

const DASHES: readonly (string | undefined)[] = [
    undefined,
    '7 3',
    '2 3',
    '10 3 2 3',
    '14 4',
    '4 4',
    '8 3 2 3 2 3',
    '1 3',
];

export const seriesColor = (i: number, scheme: ColorScheme): string =>
    COLORS[scheme][i % COLORS[scheme].length]!;

export const seriesDash = (i: number): string | undefined =>
    DASHES[i % DASHES.length];
