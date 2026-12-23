'use client';

import { useEffect, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { windowLabel } from '@/lib/sla';
import type { Schemas } from '@/lib/types';
import { ClockBadge } from '../tickets/[id]/ticket-client';
import { conversationSLAAction } from '../tickets/actions';

/** The open conversation's SLA clocks and service window (nothing when
 * SLA is not active). */
export function SLABadge({ conversationId }: { conversationId: string }) {
    const t = useT();
    const locale = useLocale();
    const [sla, setSla] = useState<Schemas['SLAStatus'] | null>(null);
    useEffect(() => {
        let live = true;
        void conversationSLAAction(conversationId).then((r) => {
            if (live) setSla(r.ok ? r.data : null);
        });
        return () => {
            live = false;
        };
    }, [conversationId]);
    if (!sla) return null;
    const now = new Date();
    const left = sla.window?.open
        ? windowLabel(sla.window.expires_at, now, locale)
        : null;
    return (
        <span
            className="hidden items-center gap-1 md:flex"
            data-testid="conversation-sla"
        >
            {sla.clocks.map((c) => (
                <ClockBadge key={c.id} clock={c} now={now} locale={locale} />
            ))}
            {left && (
                <span className="text-xs text-muted-foreground">
                    {t('sla.window', { when: left })}
                </span>
            )}
        </span>
    );
}
