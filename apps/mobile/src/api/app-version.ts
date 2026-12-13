import * as Application from 'expo-application';

/** The header the API reads the app's version from (docs/MOBILE-101.md). */
export const APP_VERSION_HEADER = 'X-App-Version';

/**
 * The app's version as the API takes it: digits, dots and an optional
 * pre-release, at most 40 characters. Undefined when the native version
 * is missing or not of that form (tests, odd builds).
 */
export function appVersionHeaderValue(
    raw: string | null | undefined = Application.nativeApplicationVersion,
): string | undefined {
    const v = (raw ?? '').trim();
    return /^\d+(\.\d+)*(-[0-9A-Za-z.-]+)?$/.test(v) && v.length <= 40
        ? v
        : undefined;
}

/** `{ 'X-App-Version': … }` for requests made outside the API client. */
export function appVersionHeaders(): Record<string, string> {
    const v = appVersionHeaderValue();
    return v ? { [APP_VERSION_HEADER]: v } : {};
}
