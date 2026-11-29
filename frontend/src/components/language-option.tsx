import { localeNames, type Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';

/** Flag of a panel language (SVG). Decorative: the language name next to
 * it carries the meaning. */
export function LanguageFlag({
    locale,
    className,
}: {
    locale: Locale;
    className?: string;
}) {
    const cls = cn(
        'inline-block h-[0.9em] w-[1.2em] shrink-0 overflow-hidden rounded-[2px] shadow-[0_0_0_1px_rgb(0_0_0/0.08)]',
        className,
    );
    if (locale === 'tr') {
        return (
            <svg viewBox="0 0 30 20" className={cls} aria-hidden data-flag="tr">
                <rect width="30" height="20" fill="#E30A17" />
                <circle cx="11.25" cy="10" r="5" fill="#fff" />
                <circle cx="12.5" cy="10" r="4" fill="#E30A17" />
                <polygon
                    fill="#fff"
                    points="16.6,10 19.95,8.91 17.88,11.76 17.88,8.24 19.95,11.09"
                />
            </svg>
        );
    }
    return (
        <svg
            viewBox="0 0 60 30"
            className={cls}
            aria-hidden
            data-flag="en"
            preserveAspectRatio="xMidYMid slice"
        >
            <clipPath id="lang-flag-gb">
                <path d="M0,0 v30 h60 v-30 z" />
            </clipPath>
            <clipPath id="lang-flag-gb-t">
                <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
            </clipPath>
            <g clipPath="url(#lang-flag-gb)">
                <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
                <path
                    d="M0,0 L60,30 M60,0 L0,30"
                    stroke="#fff"
                    strokeWidth="6"
                />
                <path
                    d="M0,0 L60,30 M60,0 L0,30"
                    clipPath="url(#lang-flag-gb-t)"
                    stroke="#C8102E"
                    strokeWidth="4"
                />
                <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
                <path
                    d="M30,0 v30 M0,15 h60"
                    stroke="#C8102E"
                    strokeWidth="6"
                />
            </g>
        </svg>
    );
}

/** A language as pickers show it: flag and name in its own language. */
export function LanguageOption({
    locale,
    className,
}: {
    locale: Locale;
    className?: string;
}) {
    return (
        <span
            className={cn('inline-flex items-center gap-2', className)}
            lang={locale}
        >
            <LanguageFlag locale={locale} />
            <span>{localeNames[locale]}</span>
        </span>
    );
}
