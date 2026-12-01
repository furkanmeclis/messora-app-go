import { Platform, type TextStyle } from 'react-native';

/**
 * The platform's own type scale in the system font (SF Pro on iOS, Roboto
 * on Android), for the React Native parts the kit draws next to native
 * controls: list cells, chat bubbles, the composer. Sizes follow Apple's
 * text styles and Material 3's type roles, and scale with dynamic type.
 */
type Role =
    | 'title'
    | 'headline'
    | 'body'
    | 'bodyStrong'
    | 'callout'
    | 'subhead'
    | 'footnote'
    | 'caption'
    | 'caption2';

const ios: Record<Role, TextStyle> = {
    title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
    headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
    body: { fontSize: 17, lineHeight: 22 },
    bodyStrong: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
    callout: { fontSize: 16, lineHeight: 21 },
    subhead: { fontSize: 15, lineHeight: 20 },
    footnote: { fontSize: 13, lineHeight: 18 },
    caption: { fontSize: 12, lineHeight: 16 },
    caption2: { fontSize: 11, lineHeight: 13 },
};

/**
 * Material 3's roles. Android adds the font's extra top and bottom padding
 * to every text by default, which pushes text off centre in pills, badges
 * and rows and makes lines look taller than iOS's; the scale turns it off
 * (each role's line height already leaves room for accents such as İ, Ş).
 */
const androidRoles: Record<Role, TextStyle> = {
    title: { fontSize: 22, lineHeight: 28, fontWeight: '500' },
    headline: { fontSize: 16, lineHeight: 24, fontWeight: '500' },
    body: { fontSize: 16, lineHeight: 22 },
    bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
    callout: { fontSize: 15, lineHeight: 20 },
    subhead: { fontSize: 14, lineHeight: 20 },
    footnote: { fontSize: 13, lineHeight: 18 },
    caption: { fontSize: 12, lineHeight: 16 },
    caption2: { fontSize: 11, lineHeight: 16 },
};

const android = Object.fromEntries(
    Object.entries(androidRoles).map(([role, style]) => [
        role,
        { ...style, includeFontPadding: false },
    ]),
) as Record<Role, TextStyle>;

export const systemType: Record<Role, TextStyle> =
    Platform.OS === 'android' ? android : ios;

/** Dynamic type cap for dense chrome (cells keep working at AX sizes). */
export const MAX_FONT_SCALE = 1.6;
