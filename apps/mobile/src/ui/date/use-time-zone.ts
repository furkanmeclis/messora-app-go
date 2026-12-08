import { useMemo } from 'react';

import { useMe } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';

import { deviceTimeZone, formatIn, safeTimeZone, zoneLabel } from './zoned';

/**
 * The time zone of the person's profile, in which the app shows and picks
 * planned times (a campaign's start, an offer's dates), as the panel does.
 * Until the profile is loaded it is the phone's.
 */
export function useTimeZone() {
    const me = useMe();
    const { intl } = useI18n();
    const zone = safeTimeZone(me.data?.user?.timezone);
    return useMemo(
        () => ({
            zone,
            /** The phone's own zone. */
            device: deviceTimeZone(),
            /** "Istanbul (GMT+3)". */
            label: (at: string | Date = new Date()) =>
                zoneLabel(new Date(at), zone, intl),
            /** An instant on the person's clock, in the app's language. */
            format: (at: string | Date, options?: Intl.DateTimeFormatOptions) =>
                formatIn(at, zone, intl, options),
        }),
        [zone, intl],
    );
}
