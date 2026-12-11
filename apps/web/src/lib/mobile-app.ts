/**
 * The iOS app in the panel: Safari's Smart App Banner and the panel's own
 * "Get the app" prompt for Apple devices where that banner never shows
 * (docs/MOBILE-101.md). Pure, so it can be unit-tested.
 */
import { opensApp } from './app-links.ts';

export const APP_STORE_ID = '6842808570';
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/**
 * The page's address for the banner's app-argument when the app handles
 * it (the same allow-list as the associated domains), else undefined.
 */
export function appArgument(
    origin: string,
    pathAndQuery: string,
): string | undefined {
    if (!/^https?:\/\/[a-z0-9.\-:[\]]+$/i.test(origin)) return undefined;
    if (!opensApp(pathAndQuery)) return undefined;
    return origin + pathAndQuery;
}

/** The content of <meta name="apple-itunes-app">. */
export function smartBannerContent(argument?: string): string {
    return argument
        ? `app-id=${APP_STORE_ID}, app-argument=${argument}`
        : `app-id=${APP_STORE_ID}`;
}

export type Device = {
    userAgent: string;
    /** navigator.maxTouchPoints (iPadOS reports itself as a Mac). */
    maxTouchPoints: number;
};

// Browsers on iOS and iPadOS other than Safari, and apps' own web views.
const OTHER_IOS_BROWSER =
    /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV|LinkedInApp|Line\//;

/**
 * Whether the device is an Apple one on which Safari's Smart App Banner
 * does not show: another browser on iPhone or iPad, or any browser on a
 * Mac. Safari on iPhone and iPad shows the banner itself.
 */
export function needsAppPrompt(d: Device): boolean {
    const ua = d.userAgent;
    const iPhoneOrIPad = /iPhone|iPad|iPod/.test(ua);
    const mac = /Macintosh/.test(ua);
    if (iPhoneOrIPad) return OTHER_IOS_BROWSER.test(ua);
    // iPadOS asks for desktop sites with a Mac user agent: touch tells it.
    if (mac && d.maxTouchPoints > 1) return OTHER_IOS_BROWSER.test(ua);
    return mac;
}

/** What the prompt remembers in the browser (localStorage). */
export type PromptState = {
    /** The first visit to the panel (ms). */
    firstSeen?: number;
    /** The last time the prompt was shown (ms). */
    lastShown?: number;
    /** Users (ids) who dismissed it. */
    dismissed?: string[];
};

export const PROMPT_FIRST_DELAY_MS = 5 * 60 * 1000;
export const PROMPT_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

// Pages where the prompt would get in the way of getting started.
const QUIET_PATHS = ['/welcome', '/onboarding', '/settings/phone-numbers'];

/**
 * Whether to show the prompt now: never to a user who dismissed it, never
 * in the first minutes after the first visit, at most once a week and
 * never while setting up.
 */
export function shouldShowAppPrompt(
    s: PromptState,
    userId: string,
    pathname: string,
    now: number,
): boolean {
    if (s.dismissed?.includes(userId)) return false;
    if (QUIET_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/')))
        return false;
    if (s.firstSeen === undefined || now - s.firstSeen < PROMPT_FIRST_DELAY_MS)
        return false;
    return s.lastShown === undefined || now - s.lastShown >= PROMPT_INTERVAL_MS;
}

/** Parses stored state, dropping anything malformed. */
export function readPromptState(raw: string | null): PromptState {
    try {
        const v: unknown = JSON.parse(raw ?? '{}');
        if (!v || typeof v !== 'object') return {};
        const o = v as Record<string, unknown>;
        const num = (x: unknown) =>
            typeof x === 'number' && Number.isFinite(x) ? x : undefined;
        return {
            firstSeen: num(o.firstSeen),
            lastShown: num(o.lastShown),
            dismissed: Array.isArray(o.dismissed)
                ? o.dismissed
                      .filter((x): x is string => typeof x === 'string')
                      .slice(-20)
                : undefined,
        };
    } catch {
        return {};
    }
}
