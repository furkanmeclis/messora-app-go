import type { ColorScheme, Palette } from './tokens';

type RGB = { r: number; g: number; b: number; a: number };

/** Parses #rgb, #rrggbb and #rrggbbaa; anything else is null. */
export function parseHex(input: string): RGB | null {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(input.trim());
    if (!m?.[1]) return null;
    let hex = m[1];
    if (hex.length === 3)
        hex = hex
            .split('')
            .map((c) => c + c)
            .join('');
    const n = (i: number) => parseInt(hex.slice(i, i + 2), 16);
    return {
        r: n(0),
        g: n(2),
        b: n(4),
        a: hex.length === 8 ? n(6) / 255 : 1,
    };
}

function toHex({ r, g, b }: Omit<RGB, 'a'>): string {
    const h = (v: number) =>
        Math.round(Math.min(255, Math.max(0, v)))
            .toString(16)
            .padStart(2, '0');
    return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

/** WCAG 2.x relative luminance. */
export function luminance(hex: string): number {
    const c = parseHex(hex);
    if (!c) return 0;
    const ch = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
}

/** WCAG contrast ratio between two opaque colours (1–21). */
export function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
        number,
        number,
    ];
    return (hi + 0.05) / (lo + 0.05);
}

/** Mixes `a` toward `b` by `t` (0–1). */
export function mix(a: string, b: string, t: number): string {
    const x = parseHex(a);
    const y = parseHex(b);
    if (!x || !y) return a;
    return toHex({
        r: x.r + (y.r - x.r) * t,
        g: x.g + (y.g - x.g) * t,
        b: x.b + (y.b - x.b) * t,
    });
}

/** AA for body text. */
export const AA = 4.5;

/**
 * Colours that tell things apart without a meaning of their own (a person, a
 * topic). Good, waiting and wrong are tones of the palette instead
 * (`success`, `warning`, `danger`).
 */
export const HUES = {
    indigo: '#4B4AD6',
    teal: '#0F766E',
    pink: '#B4235A',
    orange: '#9A3412',
    blue: '#1D4ED8',
    violet: '#6D28D9',
} as const;

export type Hue = keyof typeof HUES;

const softCache = new Map<string, { bg: string; fg: string }>();

/**
 * A colour as a soft fill and a text or icon colour on it that is readable
 * (AA) in the theme, however light or dark the colour itself is.
 */
export function softColors(
    color: string,
    scheme: ColorScheme,
): { bg: string; fg: string } {
    const key = `${scheme}${color}`;
    const known = softCache.get(key);
    if (known) return known;
    const dark = scheme === 'dark';
    const base = parseHex(color) ? color : HUES.indigo;
    const bg = mix(dark ? '#18191F' : '#FFFFFF', base, dark ? 0.32 : 0.14);
    let fg = base;
    for (let i = 0; i < 20 && contrast(fg, bg) < AA; i++)
        fg = mix(fg, dark ? '#FFFFFF' : '#000000', 0.12);
    const made = { bg, fg };
    softCache.set(key, made);
    return made;
}

/**
 * The workspace accent applied to a palette. The accent replaces the primary
 * colour only when it keeps AA contrast for its text and against the page
 * background (as a link/icon colour, 3:1); otherwise it is lightened or
 * darkened until it does, and dropped if that fails.
 */
export function withAccent(
    palette: Palette,
    accent: string | null | undefined,
    scheme: ColorScheme,
): Palette {
    if (!accent || !parseHex(accent) || parseHex(accent)!.a < 1) return palette;
    const toward = scheme === 'dark' ? '#FFFFFF' : '#000000';
    let primary = toHex(parseHex(accent)!);
    for (let i = 0; i < 10; i++) {
        if (contrast(primary, palette.background) >= 3) break;
        primary = mix(primary, toward, 0.1);
    }
    if (contrast(primary, palette.background) < 3) return palette;
    const onPrimary =
        contrast(primary, '#FFFFFF') >= contrast(primary, '#0B1220')
            ? '#FFFFFF'
            : '#0B1220';
    if (contrast(primary, onPrimary) < AA) return palette;
    const base = scheme === 'dark' ? palette.surface : '#FFFFFF';
    const primarySoft = mix(base, primary, scheme === 'dark' ? 0.22 : 0.12);
    const onPrimarySoft =
        scheme === 'dark'
            ? mix(primary, '#FFFFFF', 0.7)
            : mix(primary, '#000000', 0.45);
    return {
        ...palette,
        primary,
        onPrimary,
        primarySoft,
        onPrimarySoft:
            contrast(onPrimarySoft, primarySoft) >= AA
                ? onPrimarySoft
                : palette.text,
        focus: primary,
    };
}
