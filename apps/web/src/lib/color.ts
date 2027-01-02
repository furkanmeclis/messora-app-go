/**
 * Colours a person picks freely, free of React so they can be unit tested:
 * hex and HSV, and the shade of a colour that stays readable.
 */

export type Hsv = { h: number; s: number; v: number };

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

/** "#0F766E", "0f766e" and "#abc" as "#rrggbb"; null for anything else. */
export function parseHex(text: string): string | null {
    const m = HEX.exec(text.trim())?.[1];
    if (!m) return null;
    const full = m.length === 3 ? [...m].map((c) => c + c).join('') : m;
    return `#${full.toLowerCase()}`;
}

const channels = (hex: string): [number, number, number] => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
];

const toHex = (rgb: readonly number[]) =>
    `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

export function hexToHsv(hex: string): Hsv {
    const [r, g, b] = channels(hex).map((c) => c / 255) as [
        number,
        number,
        number,
    ];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    const h =
        d === 0
            ? 0
            : max === r
              ? ((g - b) / d + 6) % 6
              : max === g
                ? (b - r) / d + 2
                : (r - g) / d + 4;
    return { h: h * 60, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
    const f = (n: number) => {
        const k = (n + h / 60) % 6;
        return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
    };
    return toHex([f(5), f(3), f(1)]);
}

function luminance(hex: string): number {
    const [r, g, b] = channels(hex).map((c) => {
        const x = c / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const mix = (a: string, b: string, share: number) => {
    const [x, y] = [channels(a), channels(b)];
    return toHex(x.map((c, i) => c + (y[i]! - c) * share));
};

/** The grounds a tile lies on, in both themes. */
const GROUND = { light: '#ffffff', dark: '#17181d' };
/** How much of the colour its tile shows. */
const TINT = { light: 0.13, dark: 0.24 };
/** What WCAG asks of an icon is 3; a little more, as the icons are thin. */
const READABLE = 4;

/**
 * The colour of an icon on its own tinted tile: the colour itself where it can
 * be read, else darker on a light theme and lighter on a dark one.
 */
export function inkOf(hex: string, theme: 'light' | 'dark'): string {
    const tile = mix(GROUND[theme], hex, TINT[theme]);
    const towards = theme === 'light' ? '#000000' : '#ffffff';
    for (let share = 0; share < 1; share += 0.05) {
        const ink = mix(hex, towards, share);
        if (contrast(ink, tile) >= READABLE) return ink;
    }
    return towards;
}
