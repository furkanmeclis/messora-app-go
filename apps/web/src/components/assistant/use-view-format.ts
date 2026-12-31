'use client';

import { useMemo } from 'react';
import { useDisplayPrefs } from '@/components/display-preferences';
import { useNumbers, useT } from '@/i18n/client';
import { valueWord } from '@/lib/assistant-facts';
import type { ViewFormat } from '@/lib/assistant-view';
import { formatDate, formatDateTime } from '@/lib/format';

/** Values of charts and tables in the member's language and time zone. */
export function useViewFormat(): ViewFormat {
    const t = useT();
    const n = useNumbers();
    const prefs = useDisplayPrefs();
    return useMemo(
        () => ({
            number: (v) => n.number(v),
            percent: (v) => n.percent(v),
            amount: (v, currency) => n.amount(v, currency),
            date: (iso, wholeDay) =>
                formatDate(
                    iso,
                    wholeDay ? { ...prefs, timeZone: 'UTC' } : prefs,
                ),
            dateTime: (iso) => formatDateTime(iso, prefs),
            yes: t('common.yes'),
            no: t('common.no'),
            word: (v) => valueWord(t, v),
        }),
        [t, n, prefs],
    );
}
