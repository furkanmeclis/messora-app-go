'use client';

import {
    ArrowDown,
    CheckCircle2,
    CircleDot,
    Clock,
    Equal,
    Flame,
    Hourglass,
    Lock,
    ArrowUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import { formatDue } from '@/lib/sla';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

export type Status = Schemas['TicketStatus'];
export type Priority = Schemas['TicketPriority'];

export const STATUSES: Status[] = [
    'open',
    'waiting_customer',
    'waiting_internal',
    'resolved',
    'closed',
];
export const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];

const STATUS_LOOK = {
    open: { icon: CircleDot, tone: 'text-primary' },
    waiting_customer: { icon: Hourglass, tone: 'text-warning' },
    waiting_internal: { icon: Clock, tone: 'text-warning' },
    resolved: { icon: CheckCircle2, tone: 'text-success' },
    closed: { icon: Lock, tone: 'text-muted-foreground' },
} as const;

const PRIORITY_LOOK = {
    low: { icon: ArrowDown, tone: 'text-muted-foreground' },
    normal: { icon: Equal, tone: 'text-muted-foreground' },
    high: { icon: ArrowUp, tone: 'text-warning' },
    urgent: { icon: Flame, tone: 'text-destructive' },
} as const;

/** A ticket's status with its icon. */
export function TicketStatusLabel({
    status,
    className,
}: {
    status: Status;
    className?: string;
}) {
    const t = useT();
    const { icon: Icon, tone } = STATUS_LOOK[status];
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap',
                className,
            )}
        >
            <Icon className={cn('size-4 shrink-0', tone)} aria-hidden />
            {t(`tickets.statuses.${status}`)}
        </span>
    );
}

/** A ticket's priority with its icon. */
export function TicketPriorityLabel({
    priority,
    className,
}: {
    priority: Priority;
    className?: string;
}) {
    const t = useT();
    const { icon: Icon, tone } = PRIORITY_LOOK[priority];
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap',
                className,
            )}
        >
            <Icon className={cn('size-4 shrink-0', tone)} aria-hidden />
            {t(`tickets.priorities.${priority}`)}
        </span>
    );
}

/** One SLA clock as a coloured badge. */
export function ClockBadge({
    clock,
    now,
    locale,
}: {
    clock: Schemas['SLAClock'];
    now: Date;
    locale: string;
}) {
    const t = useT();
    const kind = t(
        clock.kind === 'first_response'
            ? 'sla.firstResponse'
            : clock.kind === 'next_response'
              ? 'sla.nextResponse'
              : 'sla.resolution',
    );
    const pastDue =
        clock.state === 'running' &&
        clock.due_at &&
        Date.parse(clock.due_at) <= now.getTime();
    if (clock.breached || pastDue) {
        return (
            <Badge variant="destructive" data-testid="sla-badge">
                {t('sla.breached', { kind })}
            </Badge>
        );
    }
    if (clock.state === 'paused') {
        return <Badge variant="outline">{t('sla.paused', { kind })}</Badge>;
    }
    if (clock.state !== 'running' || !clock.due_at) return null;
    const due = formatDue(clock.due_at, now, locale);
    return (
        <Badge
            variant="outline"
            data-testid="sla-badge"
            className={cn(
                due.tone === 'warn' &&
                    'border-amber-500 text-amber-700 dark:text-amber-300',
                due.tone === 'breach' && 'border-destructive text-destructive',
            )}
        >
            {t('sla.due', { kind, due: due.label })}
        </Badge>
    );
}
