import { useEffect, useState } from 'react';

import { useI18n } from '@/i18n/i18n';

/** value, updated `ms` after the last change. */
export function useDebounced<T>(value: T, ms = 300): T {
    const [out, setOut] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setOut(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return out;
}

/** Day, month and year in the app language. */
export function useFormatDate() {
    const { intl } = useI18n();
    return (iso: string | null | undefined, time = false) => {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat(intl, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
        }).format(d);
    };
}
