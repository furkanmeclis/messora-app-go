/**
 * The icon and the colour of a chat, free of React so it can be unit tested.
 * The server keeps the same lists (assistant/look.go).
 */
import { parseHex } from './color.ts';

export const LOOK_ICONS = [
    'inbox',
    'bag',
    'megaphone',
    'file',
    'person',
    'tag',
    'truck',
    'chart',
    'star',
    'heart',
    'calendar',
    'card',
    'box',
    'phone',
    'pin',
    'idea',
] as const;
export type LookIcon = (typeof LOOK_ICONS)[number];

/** indigo, blue, cyan, teal, green, orange, pink, violet */
export const READY_COLORS = [
    '#4b4ad6',
    '#1d4ed8',
    '#0e7490',
    '#0f766e',
    '#4d7c0f',
    '#c2410c',
    '#b4235a',
    '#7c3aed',
] as const;

/** The colour of the n-th thing of a list that has none of its own. */
export const colorAt = (n: number): string =>
    [2, 7, 5, 3, 1, 6, 4, 0].map((i) => READY_COLORS[i]!)[n % 8]!;

const LAST = 3;

/** The last own colours with this one first; a ready colour is not kept. */
export function lastColors(kept: readonly string[], now?: string): string[] {
    const ready: readonly string[] = READY_COLORS;
    return [now ?? '', ...kept]
        .map((c) => parseHex(c))
        .filter(
            (c, i, all): c is string =>
                c !== null && !ready.includes(c) && all.indexOf(c) === i,
        )
        .slice(0, LAST);
}
