'use client';

import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { statusTone, type StatusTone } from '@/lib/data-requests';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

type DataRequest = Schemas['DataRequest'];

const TONE: Record<StatusTone, string> = {
    waiting:
        'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    active: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    done: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    bad: 'border-destructive/40 bg-destructive/10 text-destructive',
    muted: 'text-muted-foreground',
};

/** A data request's status as a coloured badge. */
export function DataRequestStatusBadge({ status }: { status: string }) {
    const t = useT();
    return (
        <Badge
            variant="outline"
            className={cn('whitespace-nowrap', TONE[statusTone(status)])}
            data-testid="data-request-status"
            data-status={status}
        >
            {t(`privacy.statuses.${status}` as MessageKey)}
        </Badge>
    );
}

/** A data request's steps, oldest first. */
export function DataRequestTimeline({ request }: { request: DataRequest }) {
    const t = useT();
    const fmt = useFormatDateTime();
    return (
        <ol
            className="grid gap-2 border-l pl-4"
            aria-label={t('privacy.list.timeline')}
        >
            {request.events.map((e) => (
                <li key={e.id} className="relative text-sm">
                    <span
                        aria-hidden
                        className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary/60"
                    />
                    <span className="font-medium">
                        {t(`privacy.events.${e.event}` as MessageKey)}
                    </span>
                    <span className="text-muted-foreground">
                        {' · '}
                        {e.actor_name ??
                            t(`privacy.actors.${e.actor_kind}` as MessageKey)}
                        {' · '}
                        {fmt(e.created_at)}
                    </span>
                    {e.note && (
                        <p className="mt-0.5 whitespace-pre-line text-muted-foreground">
                            {e.note}
                        </p>
                    )}
                </li>
            ))}
        </ol>
    );
}

/** The declarations accepted with a request. */
export function DataRequestDeclarations({ request }: { request: DataRequest }) {
    const t = useT();
    if (request.declarations.length === 0) return null;
    return (
        <div className="grid gap-1">
            <p className="text-xs font-medium text-muted-foreground">
                {t('privacy.list.declarations')}
            </p>
            <ul className="grid list-disc gap-1 pl-5 text-sm">
                {request.declarations.map((d) => (
                    <li key={d.key}>{d.text}</li>
                ))}
            </ul>
        </div>
    );
}
