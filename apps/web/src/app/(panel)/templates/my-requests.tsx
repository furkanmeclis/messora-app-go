import { Badge } from '@/components/ui/badge';
import { getT } from '@/i18n/server';
import type { Schemas } from '@/lib/types';

/** The caller's template requests that wait for (or got) a decision. */
export async function MyRequests({
    requests,
}: {
    requests: Schemas['ApprovalRequest'][];
}) {
    const t = await getT();
    if (requests.length === 0) return null;
    return (
        <section
            className="space-y-2 rounded-xl border p-3"
            data-testid="my-approval-requests"
        >
            <h2 className="text-sm font-medium">{t('approvals.mine')}</h2>
            <ul className="space-y-1 text-sm">
                {requests.map((r) => (
                    <li
                        key={r.id}
                        className="flex flex-wrap items-center gap-2"
                    >
                        <span>{r.summary}</span>
                        <Badge
                            variant={
                                r.status === 'approved'
                                    ? 'secondary'
                                    : r.status === 'pending'
                                      ? 'outline'
                                      : 'destructive'
                            }
                        >
                            {t(`approvals.statuses.${r.status}`)}
                        </Badge>
                        {r.reason && (
                            <span className="text-xs text-muted-foreground">
                                {r.reason}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
