import { useTimeZone } from '@/ui/date';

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
