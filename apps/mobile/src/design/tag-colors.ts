import type { ColorScheme } from './tokens';

/**
 * The colours a tag may have, keyed by the word the API stores
 * (`TagInput.color`). The keys and shades are the panel's `TAG_COLORS`
 * (apps/web/src/app/(panel)/contacts/tag-chip.tsx), converted from
 * Tailwind 4's oklch values to sRGB hex, since React Native has no oklch
 * and words such as `amber` are not colours there. The panel uses the same
 * shade in both themes, so the app does too.
 */
const PANEL_SHADES = {
    gray: '#9F9FA9', // zinc-400
    red: '#FB2C36', // red-500
    orange: '#FF6900', // orange-500
    amber: '#FE9A00', // amber-500
    yellow: '#FDC700', // yellow-400
    green: '#00C950', // green-500
    teal: '#00BBA7', // teal-500
    cyan: '#00B8DB', // cyan-500
    blue: '#2B7FFF', // blue-500
    indigo: '#615FFF', // indigo-500
    violet: '#8E51FF', // violet-500
    pink: '#F6339A', // pink-500
} as const;

export type TagColorName = keyof typeof PANEL_SHADES;

export const TAG_COLORS: Record<
    ColorScheme,
    Readonly<Record<TagColorName, string>>
> = {
    light: PANEL_SHADES,
    dark: PANEL_SHADES,
};

/**
 * The colour for a tag's word in a theme; a missing or unknown word gives
 * `fallback` (the theme's muted colour).
 */
export function tagColor(
    word: string | null | undefined,
    scheme: ColorScheme,
    fallback: string,
): string {
    const shades = TAG_COLORS[scheme];
    return word && Object.prototype.hasOwnProperty.call(shades, word)
        ? shades[word as TagColorName]
        : fallback;
}
