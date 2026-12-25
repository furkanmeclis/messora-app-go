'use client';

import { assumedLimit } from '@/i18n/meta-terms';
import { useNumbers, useT } from '@/i18n/client';
import type { PhoneNumber, Schemas } from '@/lib/types';
import { formatRate } from '../../campaigns/campaign-ui';

type QueueNumber = Schemas['CampaignQueueNumber'];

/**
 * Per number with campaigns sending or waiting: the current rate against
 * Meta's ceiling, the share campaigns get after inbox, API and automation
 * messages, how much of it they use, and the messaging limit.
 */
export function SendCapacity({
    queue,
    numbers,
}: {
    queue: QueueNumber[];
    numbers: PhoneNumber[];
}) {
    const t = useT();
    const n = useNumbers();
    const { number: fmt } = n;
    const names = new Map(
        numbers.map((p) => [p.id, p.display_phone_number || p.verified_name]),
    );
    return (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {queue.map((q) => {
                const share =
                    q.campaign_capacity_mps > 0
                        ? q.campaigns.reduce((s, c) => s + c.share_mps, 0) /
                          q.campaign_capacity_mps
                        : 0;
                const assumed = assumedLimit(t, q.limit);
                return (
                    <li
                        key={q.phone_number_id}
                        className="min-w-0 rounded-lg border bg-card p-3 text-sm"
                        data-testid="send-capacity-number"
                    >
                        <div className="truncate font-medium">
                            {names.get(q.phone_number_id) ??
                                q.phone_number_id.slice(0, 8)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                            {t('channels.capacity.line', {
                                rate: fmt(q.rate_mps),
                                ceiling: fmt(q.ceiling_mps),
                                capacity: formatRate(
                                    t,
                                    n,
                                    q.campaign_capacity_mps,
                                ),
                            })}
                        </div>
                        <div
                            className="mt-2 h-1.5 overflow-hidden rounded bg-muted"
                            aria-hidden
                        >
                            <div
                                className="h-full bg-primary"
                                style={{
                                    width: `${Math.min(100, Math.round(share * 100))}%`,
                                }}
                            />
                        </div>
                        <div className="mt-2 text-xs text-muted-foreground">
                            {q.limit.limit > 0
                                ? t('channels.capacity.limit', {
                                      used: fmt(q.limit.used),
                                      limit: fmt(q.limit.limit),
                                  })
                                : t('channels.capacity.noLimit')}
                            {assumed && <p>{assumed}</p>}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
