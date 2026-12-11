// Picks the widget copy from the app dictionaries and formats numbers and
// times for the widgets, which cannot (no Intl in the widget runtime).
import { intlLocale, type Locale } from '@/i18n/config';
import { dictionaries } from '@/i18n/messages';
import {
    createTranslator,
    type MessageKey,
    type Translate,
} from '@/i18n/translate';

import type { CountTexts, WidgetCopy } from './types';

export type Formatters = {
    locale: Locale;
    t: Translate;
    /** "1.248" (tr) / "1,248" (en). */
    number: (n: number) => string;
    /** "%92" (tr) / "92%" (en). */
    percent: (ratio: number) => string;
    /** "14:32". */
    time: (at: Date) => string;
    /** "Mon" / "Pzt". */
    weekday: (at: Date) => string;
    /** "12.11" / "12/11". */
    dayMonth: (at: Date) => string;
    /** Whole calendar days from `at` to `now` (0 today, 1 yesterday). */
    daysAgo: (at: Date, now: Date) => number;
};

/**
 * Formatters in the app language. `timeZone` is for tests; on the phone the
 * device's zone applies, as everywhere in the app.
 */
export function formatters(locale: Locale, timeZone?: string): Formatters {
    const tag = intlLocale(locale);
    const zone = timeZone ? { timeZone } : {};
    const num = new Intl.NumberFormat(tag);
    const pct = new Intl.NumberFormat(tag, {
        style: 'percent',
        maximumFractionDigits: 0,
    });
    const hm = new Intl.DateTimeFormat(tag, {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        ...zone,
    });
    const wd = new Intl.DateTimeFormat(tag, { weekday: 'short', ...zone });
    const ymd = new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        ...zone,
    });
    const ymdOf = (d: Date) => {
        const parts = ymd.formatToParts(d);
        const get = (type: string) =>
            Number(parts.find((p) => p.type === type)?.value ?? 0);
        return { y: get('year'), m: get('month'), d: get('day') };
    };
    const dayNumber = (d: Date) => {
        const p = ymdOf(d);
        return Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86_400_000);
    };
    // Written out: Intl's day-month patterns differ between engines (and
    // Turkish ICU gives "01/12" where people write "01.12").
    const sep = locale === 'tr' || locale === 'de' ? '.' : '/';
    const two = (n: number) => String(n).padStart(2, '0');
    return {
        locale,
        t: createTranslator(dictionaries[locale], locale),
        number: (n) => num.format(n),
        percent: (r) => pct.format(Number.isFinite(r) ? r : 0),
        time: (d) => hm.format(d),
        weekday: (d) => wd.format(d),
        dayMonth: (d) => {
            const p = ymdOf(d);
            return `${two(p.d)}${sep}${two(p.m)}`;
        },
        daysAgo: (at, now) => dayNumber(now) - dayNumber(at),
    };
}

/** "99+" above 99, else the number in the app's grouping. */
export function countText(f: Formatters, n: number): string {
    return n > 99 ? '99+' : f.number(n);
}

/**
 * `{count}` keys with a plural form: the translator picks the form from the
 * raw number but writes it unformatted ("1356"), so the formatted number
 * ("1.356" / "1,356") replaces it.
 */
export function pluralCount(f: Formatters, key: MessageKey, n: number) {
    const raw = f.t(key, { count: n });
    return raw.replace(String(n), f.number(n));
}

const KINDS = new Set([
    'text',
    'image',
    'video',
    'audio',
    'document',
    'sticker',
    'location',
    'contacts',
    'template',
    'interactive',
    'reaction',
    'button',
]);

/** "Photo" / "Fotoğraf" for a message type (inbox.kind.*). */
export function kindLabel(t: Translate, type: string): string {
    return t(
        (KINDS.has(type)
            ? `inbox.kind.${type}`
            : 'inbox.kind.unknown') as MessageKey,
    );
}

/** The copy every widget may show, with the counts filled in. */
export function widgetCopy(f: Formatters, counts: CountTexts): WidgetCopy {
    const { t } = f;
    return {
        inbox: t('widgets.inbox'),
        campaign: t('widgets.campaign'),
        messora: t('widgets.messora'),
        unread: t('widgets.unread'),
        unassigned: t('widgets.unassigned'),
        mine: t('widgets.mine'),
        unreadShort: t('widgets.unreadShort'),
        unassignedShort: t('widgets.unassignedShort', {
            count: counts.unassigned,
        }),
        mineShort: t('widgets.mineShort', { count: counts.mine }),
        unreadLine: t('widgets.unreadLine', { count: counts.unread }),
        unassignedLine: t('widgets.unassignedLine', {
            count: counts.unassigned,
        }),
        mineLine: t('widgets.mineLine', { count: counts.mine }),
        unassignedMineLine: t('widgets.unassignedMineLine', {
            unassigned: counts.unassigned,
            mine: counts.mine,
        }),
        allCaughtUp: t('widgets.allCaughtUp'),
        noMore: t('widgets.noMore'),
        openInbox: t('widgets.openInbox'),
        emptyTitle: t('widgets.emptyTitle'),
        emptyBody: t('widgets.emptyBody'),
        noCampaignTitle: t('widgets.noCampaignTitle'),
        noCampaignBody: t('widgets.noCampaignBody'),
        readShort: t('widgets.readShort'),
        repliedShort: t('widgets.repliedShort'),
        signedOutTitle: t('widgets.signedOutTitle'),
        signedOutBody: t('widgets.signedOutBody'),
        noAccess: t('widgets.noAccess'),
        noAccessCampaigns: t('widgets.noAccessCampaigns'),
        errorTitle: t('widgets.errorTitle'),
        errorBody: t('widgets.errorBody'),
    };
}
