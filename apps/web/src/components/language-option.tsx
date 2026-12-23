import { localeNames, type Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';

/** Plain striped flags: horizontal or vertical bands (colour, share of
 * the flag), top or left first. */
const BANDS: Partial<Record<Locale, ['h' | 'v', [string, number][]]>> = {
    de: [
        'h',
        [
            ['#000000', 1],
            ['#DD0000', 1],
            ['#FFCE00', 1],
        ],
    ],
    fr: [
        'v',
        [
            ['#002654', 1],
            ['#FFFFFF', 1],
            ['#CE1126', 1],
        ],
    ],
    it: [
        'v',
        [
            ['#009246', 1],
            ['#FFFFFF', 1],
            ['#CE2B37', 1],
        ],
    ],
    es: [
        'h',
        [
            ['#AA151B', 1],
            ['#F1BF00', 2],
            ['#AA151B', 1],
        ],
    ],
};

/** Flag of a panel language (SVG). Decorative: the language name next to
 * it carries the meaning. */
export function LanguageFlag({
    locale,
    className,
}: {
    locale: Locale;
    className?: string;
}) {
    // The box sets the size, the same for every flag: menus and buttons size
    // the bare icons in them to squares, which bent the flags.
    return (
        <span
            aria-hidden
            className={cn(
                'inline-flex h-3.5 w-[1.3125rem] shrink-0 overflow-hidden rounded-[3px] align-middle shadow-[0_0_0_1px_rgb(0_0_0/0.1)]',
                className,
            )}
        >
            <FlagSvg locale={locale} />
        </span>
    );
}

function FlagSvg({ locale }: { locale: Locale }) {
    const cls = 'block size-full';
    const bands = BANDS[locale];
    if (bands) {
        const [dir, parts] = bands;
        const total = parts.reduce((sum, [, share]) => sum + share, 0);
        const rects = parts.map(([fill, share], i) => ({
            fill,
            from: parts.slice(0, i).reduce((sum, [, s]) => sum + s, 0) / total,
            size: share / total,
        }));
        return (
            <svg
                viewBox="0 0 30 20"
                className={cls}
                aria-hidden
                data-flag={locale}
                preserveAspectRatio="none"
            >
                {rects.map(({ fill, from, size }, i) =>
                    dir === 'h' ? (
                        <rect
                            key={i}
                            y={20 * from}
                            width="30"
                            height={20 * size}
                            fill={fill}
                        />
                    ) : (
                        <rect
                            key={i}
                            x={30 * from}
                            width={30 * size}
                            height="20"
                            fill={fill}
                        />
                    ),
                )}
            </svg>
        );
    }
    if (locale === 'tr') {
        return (
            <svg
                viewBox="0 0 30 20"
                className={cls}
                aria-hidden
                data-flag="tr"
                preserveAspectRatio="xMidYMid slice"
            >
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
