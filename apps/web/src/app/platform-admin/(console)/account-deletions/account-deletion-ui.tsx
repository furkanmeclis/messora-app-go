'use client';

import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';

type Deletion = Schemas['AccountDeletion'];

export const ACCOUNT_DELETION_STATUSES = [
    'scheduled',
    'running',
    'cancelled',
    'completed',
    'failed',
] as const;

/** An account deletion's status as a badge. */
export function AccountDeletionBadge({ status }: { status: string }) {
    const t = useT();
    const variant =
        status === 'failed'
            ? 'destructive'
            : status === 'scheduled' || status === 'running'
              ? 'secondary'
              : 'outline';
    return (
        <Badge
            variant={variant}
            data-testid="account-deletion-status"
            data-status={status}
        >
            {t(`privacy.accounts.statuses.${status}` as MessageKey)}
        </Badge>
    );
}

/** The dates, the client and the workspace decisions of one deletion. */
export function AccountDeletionDetails({
    deletion: d,
}: {
    deletion: Deletion;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const rows: [string, string][] = [
        [t('privacy.accounts.requested'), fmt(d.requested_at)],
        [t('privacy.accounts.scheduledFor'), fmt(d.scheduled_for)],
        [t('privacy.accounts.client'), d.client],
    ];
    if (d.cancelled_at)
        rows.push([
            t('privacy.accounts.cancelled'),
            `${fmt(d.cancelled_at)} · ${t(`privacy.accounts.cancelledBy.${d.cancelled_by ?? 'user'}` as MessageKey)}`,
        ]);
    if (d.completed_at)
        rows.push([t('privacy.accounts.completed'), fmt(d.completed_at)]);
    return (
        <div className="grid gap-2 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            {d.workspaces.length > 0 && (
                <ul className="grid gap-1">
                    {d.workspaces.map((w) => (
                        <li
                            key={w.tenant_id}
                            className="flex flex-wrap items-center gap-2"
                        >
                            <span className="font-medium">{w.name}</span>
                            <Badge variant="outline">
                                {t(
                                    `account.deletion.actions.${w.action}` as MessageKey,
                                )}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
