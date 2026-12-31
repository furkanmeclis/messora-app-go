/**
 * One colour per series, the same as in the PDF, in this order; lines differ
 * in their dashes too.
 */
const SERIES = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--warning)',
    'var(--chart-3)',
    'oklch(0.62 0.24 305)',
    'var(--chart-5)',
    'oklch(0.62 0.22 350)',
    'var(--muted-foreground)',
];
export const seriesColor = (i: number) => SERIES[i % SERIES.length]!;

const DASHES = [
    undefined,
    '7 3',
    '2 3',
    '10 3 2 3',
    '14 4',
    '4 4',
    '8 3 2 3 2 3',
    '1 3',
];
export const seriesDash = (i: number) => DASHES[i % DASHES.length];
