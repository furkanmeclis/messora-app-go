/**
 * Pure helpers behind the kit's Android (Jetpack Compose) paths: the brand
 * Material 3 palette and where a form row's value goes. iOS does not use
 * them. Tested in `kit-android.test.ts`.
 */
import type { MaterialColors } from '@expo/ui/jetpack-compose';

import { mix } from '@/design/color';
import type { ColorScheme, Palette } from '@/design/tokens';

/** Material 3 roles as the app's colour strings (`#RRGGBB` or `rgba()`). */
export type MaterialOverrides = Partial<Record<keyof MaterialColors, string>>;

/** The Android form's surfaces, from the app's palette. */
export type AndroidSurfaces = {
    /** Behind the form's sections. */
    page: string;
    /** A section's card. */
    card: string;
    /** Menus and dropdowns: a step above the card. */
    menu: string;
    /** The lines between a section's rows. */
    divider: string;
};

export function androidSurfaces(
    colors: Palette,
    scheme: ColorScheme,
): AndroidSurfaces {
    return scheme === 'dark'
        ? {
              page: colors.background,
              card: colors.surfaceRaised,
              menu: mix(colors.surfaceRaised, '#FFFFFF', 0.08),
              divider: colors.border,
          }
        : {
              page: colors.surfaceSunken,
              card: colors.surface,
              menu: colors.surface,
              divider: colors.border,
          };
}

/**
 * Material 3 roles that replace the seeded palette's, so every Compose
 * control draws in Messora's colours. A palette seeded from the indigo
 * alone still has a pink tertiary (the M3 expressive menu's selected item)
 * and grey-violet containers; hosts without the seed follow the wallpaper
 * (Material You), which made segmented buttons green. Secondary and
 * tertiary are the accent's family too.
 */
export function materialOverrides(
    colors: Palette,
    scheme: ColorScheme,
): MaterialOverrides {
    const s = androidSurfaces(colors, scheme);
    const dark = scheme === 'dark';
    const step = (t: number) => mix(s.page, dark ? '#FFFFFF' : '#000000', t);
    const accent = {
        main: colors.primary,
        on: colors.onPrimary,
        container: colors.primarySoft,
        onContainer: colors.onPrimarySoft,
    };
    return {
        primary: accent.main,
        onPrimary: accent.on,
        primaryContainer: accent.container,
        onPrimaryContainer: accent.onContainer,
        inversePrimary: accent.main,
        secondary: accent.main,
        onSecondary: accent.on,
        secondaryContainer: accent.container,
        onSecondaryContainer: accent.onContainer,
        tertiary: accent.main,
        onTertiary: accent.on,
        tertiaryContainer: accent.container,
        onTertiaryContainer: accent.onContainer,
        surfaceTint: accent.main,
        background: s.page,
        onBackground: colors.text,
        surface: s.page,
        onSurface: colors.text,
        surfaceVariant: colors.surfaceSunken,
        onSurfaceVariant: colors.textMuted,
        surfaceContainerLowest: dark ? step(0.02) : '#FFFFFF',
        surfaceContainerLow: dark ? step(0.04) : '#FFFFFF',
        surfaceContainer: s.menu,
        surfaceContainerHigh: dark ? step(0.1) : step(0.04),
        surfaceContainerHighest: dark ? step(0.13) : step(0.07),
        outline: dark ? mix(s.page, '#FFFFFF', 0.3) : '#8E909A',
        outlineVariant: dark ? mix(s.page, '#FFFFFF', 0.12) : '#E0E1E7',
        error: colors.danger,
        onError: colors.onDanger,
    };
}

/** Where a form row shows its value on Android. */
export type ValuePlacement =
    | {
          at: 'trailing';
          /** Share of the row the value may take. */ fraction: number;
      }
    | { at: 'subtitle' };

/** Values longer than this go under the title. */
export const TRAILING_MAX = 24;
/** Title and value longer than this together do not share a line. */
const LINE_BUDGET = 38;

/**
 * Compose's `ListItem` measures the trailing slot first, so a long value
 * leaves the title a sliver and it wraps letter by letter. A short value
 * stays trailing with a capped share of the row (from the two lengths);
 * a long or multi-line one (emails, hashes, numbers with labels) becomes
 * the supporting text under the title.
 */
export function valuePlacement(title: string, value: string): ValuePlacement {
    const v = value.trim();
    if (
        v.includes('\n') ||
        v.length > TRAILING_MAX ||
        title.length + v.length > LINE_BUDGET
    )
        return { at: 'subtitle' };
    const share = v.length / Math.max(1, title.length + v.length);
    return {
        at: 'trailing',
        fraction: Math.round(Math.min(0.55, Math.max(0.25, share)) * 100) / 100,
    };
}

/**
 * Line limit for one line of a row's subtitle: an address without spaces
 * (an email, a link, a domain) stays on one line with an ellipsis instead
 * of breaking mid-word. Words wrap normally, and so does an opaque token
 * such as a build hash, which is read in full.
 */
export function subtitleLines(line: string): number | undefined {
    const t = line.trim();
    return !/\s/.test(t) && /[@/.]/.test(t) ? 1 : undefined;
}

/** Segmented choices above this count become a scrolling chip row. */
export const SEGMENTED_MAX = 3;
