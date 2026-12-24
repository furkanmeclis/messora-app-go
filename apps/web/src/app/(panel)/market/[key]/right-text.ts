'use client';

import { useFormatDate } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

/** Where the workspace's right to an extension comes from and when it
 * ends or renews ("Bought · Renews on 1 June"); null without one. */
export function useRightText() {
    const t = useT();
    const formatDate = useFormatDate();
    return (offer: Schemas['ExtensionOffer']): string | null => {
        const r = offer.right;
        if (!r) return null;
        const source = t(`market.offer.sources.${r.source}`);
        if (r.state === 'pending')
            return `${source} · ${t('market.offer.pending')}`;
        if (!r.ends_at) return `${source} · ${t('market.offer.permanent')}`;
        const renews =
            r.source === 'purchase' &&
            r.model === 'subscription' &&
            !r.cancel_at_period_end;
        return `${source} · ${t(
            renews ? 'market.offer.renews' : 'market.offer.ends',
            { date: formatDate(r.ends_at) },
        )}`;
    };
}
