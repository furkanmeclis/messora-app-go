import { Platform } from 'react-native';

/**
 * Messora design tokens for the app. Colours are the panel's theme
 * (apps/web/src/app/globals.css, converted from OKLCH) and the brand palette
 * (Night, Indigo, Mint, Coral, Fog; docs/design/faz17-kanvas). Keep the two in
 * step when the panel's palette changes.
 */

export const brand = {
    night: '#0B1220',
    nightRaised: '#141C2F',
    indigo: '#3B4CCA',
    indigoBright: '#5B6BF0',
    mint: '#2DD4A7',
    coral: '#FF7A59',
    fog: '#F4F6FB',
} as const;

export type ColorScheme = 'light' | 'dark';

export type Palette = {
    background: string;
    surface: string;
    surfaceRaised: string;
    surfaceSunken: string;
    text: string;
    textMuted: string;
    textInverse: string;
    border: string;
    borderStrong: string;
    primary: string;
    onPrimary: string;
    primarySoft: string;
    onPrimarySoft: string;
    success: string;
    onSuccess: string;
    warning: string;
    onWarning: string;
    danger: string;
    onDanger: string;
    ai: string;
    onAi: string;
    focus: string;
    scrim: string;
    skeleton: string;
    /** A bottom sheet's surface, and a group of rows on it. */
    sheet: string;
    sheetCard: string;
    /** Text fields: the fill, the outline (3:1, WCAG 1.4.11), the example. */
    field: string;
    fieldBorder: string;
    placeholder: string;
    /** Tinted boxes and wrong fields, each with its text colour. */
    successSoft: string;
    onSuccessSoft: string;
    warningSoft: string;
    onWarningSoft: string;
    dangerSoft: string;
    onDangerSoft: string;
};

export const palettes: Record<ColorScheme, Palette> = {
    light: {
        background: '#FCFCFE',
        surface: '#FFFFFF',
        surfaceRaised: '#FFFFFF',
        surfaceSunken: '#F1F2F7',
        text: '#121319',
        textMuted: '#5A5C65',
        textInverse: '#F8FAFF',
        border: '#E0E1E7',
        borderStrong: '#C9CAD3',
        primary: '#4B4AD6',
        onPrimary: '#F8FAFF',
        primarySoft: '#E8EDFF',
        onPrimarySoft: '#2E2B8B',
        success: '#13804B',
        onSuccess: '#FFFFFF',
        warning: '#E69812',
        onWarning: '#121319',
        danger: '#C81E1F',
        onDanger: '#FFFFFF',
        ai: brand.mint,
        onAi: brand.night,
        focus: '#6164F0',
        scrim: 'rgba(11, 18, 32, 0.45)',
        skeleton: '#E9EAF0',
        sheet: '#F3F4F8',
        sheetCard: '#FFFFFF',
        field: '#FFFFFF',
        fieldBorder: '#858893',
        placeholder: '#6C6F7A',
        successSoft: '#E3F5EB',
        onSuccessSoft: '#0B5A34',
        warningSoft: '#FBEADF',
        onWarningSoft: '#9A3412',
        dangerSoft: '#FDECEC',
        onDangerSoft: '#8F1416',
    },
    dark: {
        background: '#0B0C11',
        surface: '#13141A',
        surfaceRaised: '#18191F',
        surfaceSunken: '#0F1015',
        text: '#F3F3F6',
        textMuted: '#A2A4AC',
        textInverse: '#0C0E1C',
        border: 'rgba(255, 255, 255, 0.10)',
        borderStrong: 'rgba(255, 255, 255, 0.18)',
        primary: '#7D87FE',
        onPrimary: '#0C0E1C',
        primarySoft: '#23274D',
        onPrimarySoft: '#DDE3FF',
        success: '#47B777',
        onSuccess: '#0B0C11',
        warning: '#F0B13F',
        onWarning: '#0B0C11',
        danger: '#F75C61',
        onDanger: '#0B0C11',
        ai: brand.mint,
        onAi: brand.night,
        focus: '#7D87FE',
        scrim: 'rgba(0, 0, 0, 0.6)',
        skeleton: '#1F2026',
        sheet: '#17181E',
        sheetCard: '#22232B',
        field: '#101116',
        fieldBorder: '#757885',
        placeholder: '#8D909B',
        successSoft: '#12301F',
        onSuccessSoft: '#9BE3B9',
        warningSoft: '#3D2415',
        onWarningSoft: '#FFC59E',
        dangerSoft: '#3B1A1D',
        onDangerSoft: '#FFB9BB',
    },
};

/** 4-point spacing scale. */
export const spacing = {
    none: 0,
    xxs: 2,
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
    xxxl: 48,
} as const;

export const radius = {
    sm: 6,
    md: 10,
    lg: 12,
    xl: 16,
    xxl: 24,
    full: 999,
} as const;

/**
 * Font families, loaded in the root layout. Headings use Plus Jakarta Sans
 * 800 and the UI Inter, as on the website and the panel's sign-in screens.
 */
export const fonts = {
    display: 'PlusJakartaSans_800ExtraBold',
    displayBold: 'PlusJakartaSans_700Bold',
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
} as const;

export type TextVariant =
    | 'display'
    | 'title'
    | 'heading'
    | 'body'
    | 'bodyStrong'
    | 'label'
    | 'caption'
    | 'overline';

/**
 * Type scale. Sizes are the base at the default text size; the system's
 * dynamic type setting scales them (Text caps the multiplier per variant so
 * chrome stays usable at the largest accessibility sizes).
 */
export const typography: Record<
    TextVariant,
    {
        fontFamily: string;
        fontSize: number;
        lineHeight: number;
        letterSpacing?: number;
        maxScale: number;
        textTransform?: 'uppercase';
    }
> = {
    display: {
        fontFamily: fonts.display,
        fontSize: 30,
        lineHeight: 36,
        letterSpacing: -0.9,
        maxScale: 1.4,
    },
    title: {
        fontFamily: fonts.display,
        fontSize: 22,
        lineHeight: 28,
        letterSpacing: -0.5,
        maxScale: 1.6,
    },
    heading: {
        fontFamily: fonts.semibold,
        fontSize: 17,
        lineHeight: 24,
        maxScale: 2,
    },
    body: {
        fontFamily: fonts.regular,
        fontSize: 15,
        lineHeight: 22,
        maxScale: 2.4,
    },
    bodyStrong: {
        fontFamily: fonts.semibold,
        fontSize: 15,
        lineHeight: 22,
        maxScale: 2.4,
    },
    label: {
        fontFamily: fonts.medium,
        fontSize: 14,
        lineHeight: 20,
        maxScale: 2,
    },
    caption: {
        fontFamily: fonts.regular,
        fontSize: 12,
        lineHeight: 16,
        maxScale: 2,
    },
    overline: {
        fontFamily: fonts.semibold,
        fontSize: 11,
        lineHeight: 16,
        letterSpacing: 0.6,
        maxScale: 1.6,
        textTransform: 'uppercase',
    },
};

/** Elevation: a shadow on iOS, `elevation` on Android. */
export const elevation = {
    none: { shadowOpacity: 0, elevation: 0 },
    low: {
        shadowColor: '#0B1220',
        shadowOpacity: 0.06,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 1 },
        elevation: 1,
    },
    medium: {
        shadowColor: '#0B1220',
        shadowOpacity: 0.1,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    high: {
        shadowColor: '#0B1220',
        shadowOpacity: 0.18,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
        elevation: 12,
    },
} as const;

/** Motion durations (ms). Reduced motion turns movement into fades or nothing. */
export const motion = {
    fast: 120,
    normal: 200,
    slow: 320,
} as const;

/** Minimum touch target (WCAG 2.5.5 / platform guidelines). */
export const minTouchTarget = 44;

/**
 * How far a control's touch area reaches past its drawn height, so that a
 * compact button still has the platform's target (44 pt, 48 dp on Android).
 */
export function touchSlop(height: number, platform: string = Platform.OS) {
    const target = platform === 'android' ? 48 : minTouchTarget;
    const extra = Math.max(0, Math.ceil((target - height) / 2));
    return { top: extra, bottom: extra };
}
