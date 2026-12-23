'use client';

import { useLocale } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { ClockBadge } from '../tickets/ticket-ui';

/** The open conversation's SLA clocks (nothing when SLA is not active). */
export function SLABadge({ sla }: { sla: Schemas['SLAStatus'] | null }) {
    const locale = useLocale();
    if (!sla || sla.clocks.length === 0) return null;
    const now = new Date();
    return (
        <span
            className="flex flex-wrap items-center gap-1"
            data-testid="conversation-sla"
        >
            {sla.clocks.map((c) => (
                <ClockBadge key={c.id} clock={c} now={now} locale={locale} />
            ))}
        </span>
    );
}
