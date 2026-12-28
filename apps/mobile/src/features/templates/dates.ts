import { useT } from '@/i18n/i18n';
import { useTimeZone } from '@/ui/date';

import type { Template } from './api';
import type { TemplateSort } from './sort';

/** Times and days on the member's own clock, with the year. */
export function useTemplateDates() {
    const tz = useTimeZone();
    return {
        when: (iso: string) =>
            tz.format(iso, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            }),
        day: (iso: string) =>
            tz.format(iso, { day: 'numeric', month: 'long', year: 'numeric' }),
    };
}

/** When a template was last used, in a list in that order. */
export function useLastUsed(sort: TemplateSort) {
    const t = useT();
    const { day } = useTemplateDates();
    return (x: Template): string | undefined => {
        // Without a date: never used, or a server that does not say.
        if (sort !== 'used' || !x.last_used_at) return undefined;
        return t('templates.lastUsed', { date: day(x.last_used_at) });
    };
}
