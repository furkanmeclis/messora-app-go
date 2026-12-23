/**
 * Support tickets and feedback (docs/SUPPORT.md): helpers
 * shared by the workspace panel and the platform admin panel. Pure
 * functions; the unit tests run them under node --test.
 */

import type { MessageKey, Translate } from '@/i18n/translate';
import type { Schemas } from './types';
import { intlLocale, isLocale } from '../i18n/config.ts';

export type SupportStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type SupportPriority = 'low' | 'normal' | 'high';

export const STATUSES: SupportStatus[] = [
    'open',
    'pending',
    'resolved',
    'closed',
];
export const PRIORITIES: SupportPriority[] = ['low', 'normal', 'high'];

/**
 * A status as the support team reads it: `pending` waits for the customer,
 * while the customer's own page says it waits for them.
 */
export function adminStatus(t: Translate, s: string): string {
    return s === 'pending'
        ? t('support.admin.awaitingCustomer')
        : t(`support.status.${s}` as MessageKey);
}

/** Badge variant of a ticket status. */
export function statusVariant(
    s: string,
): 'default' | 'secondary' | 'outline' | 'destructive' {
    switch (s) {
        case 'open':
            return 'default';
        case 'pending':
            return 'secondary';
        case 'resolved':
            return 'outline';
        default:
            return 'outline';
    }
}

/** The emoji scale of the feedback widget and the satisfaction rating. */
export const RATING_EMOJI = ['😞', '🙁', '😐', '🙂', '😍'] as const;

/** A file size for people: 512 B, 12 KB, 3.4 MB. */
export function formatBytes(n: number, locale = 'tr'): string {
    const fmt = (v: number, d: number) =>
        v.toLocaleString(isLocale(locale) ? intlLocale(locale) : 'en-US', {
            maximumFractionDigits: d,
        });
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${fmt(n / 1024, 0)} KB`;
    return `${fmt(n / 1024 / 1024, 1)} MB`;
}

/** Whether a file's type is in the allowed list (`image/*` covers images). */
export function allowedType(type: string, allowed: string[]): boolean {
    const t = type.toLowerCase();
    if (!t || t === 'image/svg+xml' || t === 'text/html') return false;
    return allowed.some(
        (a) => a === t || (a.endsWith('/*') && t.startsWith(a.slice(0, -1))),
    );
}

/** The browser and operating system of a user agent (as the server sees them). */
export function browserOS(ua: string): { browser: string; os: string } {
    const ver = (token: string) => {
        const i = ua.indexOf(token);
        if (i < 0) return '';
        const m = /^[^ ;).]+/.exec(ua.slice(i + token.length));
        return m ? m[0] : '';
    };
    let browser = '';
    for (const [token, name] of [
        ['Edg/', 'Edge'],
        ['OPR/', 'Opera'],
        ['SamsungBrowser/', 'Samsung Internet'],
        ['Firefox/', 'Firefox'],
        ['FxiOS/', 'Firefox'],
        ['CriOS/', 'Chrome'],
        ['Chrome/', 'Chrome'],
    ] as const) {
        const v = ver(token);
        if (v) {
            browser = `${name} ${v}`;
            break;
        }
    }
    if (!browser && ua.includes('Safari/')) {
        browser = `Safari ${ver('Version/')}`.trim();
    }
    let os = '';
    if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac OS X') || ua.includes('Macintosh')) os = 'macOS';
    else if (ua.includes('CrOS')) os = 'ChromeOS';
    else if (ua.includes('Linux')) os = 'Linux';
    return { browser, os };
}

/** The page context the panel sends with a ticket or feedback. */
export type ClientContext = {
    page_url?: string;
    locale?: string;
    timezone?: string;
    screen?: string;
    viewport?: string;
};

/** Reads the context from the browser (call in an event handler). */
export function readClientContext(
    w: {
        location: { href: string };
        navigator: { language: string };
        screen: { width: number; height: number };
        innerWidth: number;
        innerHeight: number;
    },
    page?: string,
): ClientContext {
    let timezone = '';
    try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
        // unknown
    }
    return {
        page_url: (page ?? w.location.href).slice(0, 2000),
        locale: w.navigator.language.slice(0, 20),
        timezone: timezone.slice(0, 64),
        screen: `${w.screen.width}x${w.screen.height}`,
        viewport: `${w.innerWidth}x${w.innerHeight}`,
    };
}

/**
 * The page a ticket is about: the page the person came from (`?from=`,
 * same origin only), else the current one.
 */
export function referringPage(from: string | null, origin: string): string {
    if (!from) return '';
    try {
        const u = new URL(from, origin);
        return u.origin === origin ? u.href : '';
    } catch {
        return '';
    }
}

// ── Markdown (a safe subset, see ./markdown.ts) ────────────────────────────

export {
    parseInline,
    parseMarkdown,
    safeHref,
    safeImageSrc,
    type Block,
    type Inline,
    type ListItem,
    type MarkdownOptions,
} from './markdown.ts';

/** The languages of the support team's mail to a customer. */
export const SUPPORT_LOCALES = ['tr', 'en', 'de', 'fr', 'it', 'es'] as const;
export type SupportLocale = (typeof SUPPORT_LOCALES)[number];

/**
 * The language a reader of `asked` gets a text in, as the server chooses it:
 * the asked one, else English, else Turkish; null when none is written.
 */
export function languageFor(
    texts: Partial<Record<SupportLocale, string>>,
    asked: SupportLocale,
): SupportLocale | null {
    return ([asked, 'en', 'tr'] as const).find((l) => texts[l]?.trim()) ?? null;
}

/** A ticket category's name in the reader's language. */
export function categoryName(
    c: Schemas['SupportCategory'],
    locale: SupportLocale,
): string {
    const texts = categoryLabels(c);
    const l = languageFor(texts, locale);
    return (l && texts[l]) || c.key;
}

export function categoryLabels(
    c: Schemas['SupportCategory'],
): Partial<Record<SupportLocale, string>> {
    return {
        tr: c.label_tr,
        en: c.label_en,
        de: c.label_de,
        fr: c.label_fr,
        it: c.label_it,
        es: c.label_es,
    };
}

/** Whether an attachment is a picture the browser can show on the page. */
export function isPreviewable(contentType: string): boolean {
    return /^image\/(png|jpeg|webp|gif)$/.test(contentType);
}
