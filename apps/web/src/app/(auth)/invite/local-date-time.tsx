'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** A moment in the reader's own time zone: the visitor is not signed in, so
 * only the browser knows it (the server renders UTC, marked as such). */
export function LocalDateTime({
    iso,
    locale,
}: {
    iso: string;
    locale: string;
}) {
    const format = (server: boolean) =>
        new Intl.DateTimeFormat(locale, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            ...(server ? { timeZone: 'UTC', timeZoneName: 'short' } : {}),
        }).format(new Date(iso));
    const text = useSyncExternalStore(
        never,
        () => format(false),
        () => format(true),
    );
    return <time dateTime={iso}>{text}</time>;
}
