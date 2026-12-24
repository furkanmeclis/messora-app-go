'use client';

import { useFormatDateTime } from '@/components/display-preferences';

/** When the session ends, as the panel writes dates. */
export function SessionEnd({ at }: { at: string }) {
    const fmt = useFormatDateTime();
    return <time dateTime={at}>{fmt(at)}</time>;
}
