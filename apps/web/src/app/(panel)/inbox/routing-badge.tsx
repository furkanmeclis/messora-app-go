'use client';

import { useTransition } from 'react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useT } from '@/i18n/client';
import type { Conversation } from '@/lib/types';
import { takeConversationAction } from '../departments/actions';
import {
    useInboxDepartments,
    type InboxDepartments,
} from './departments-context';

type Reason = NonNullable<Conversation['routing_reason']>;

/** A row's department, how it got there, and its read-only state. */
export function RoutingBadge({ c }: { c: Conversation }) {
    const t = useT();
    const ctx = useInboxDepartments();
    if (!ctx) return null;
    if (c.routing_state === 'pending') {
        return (
            <Badge
                variant="outline"
                className="h-4 px-1.5 text-[10px]"
                data-testid="list-routing"
            >
                {t('departments.inbox.routing')}
            </Badge>
        );
    }
    return (
        <>
            {c.department && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Badge
                            variant="secondary"
                            className="h-4 px-1.5 text-[10px]"
                            data-testid="list-department"
                        >
                            {c.department.name}
                        </Badge>
                    </TooltipTrigger>
                    {c.routing_reason && (
                        <TooltipContent>
                            {t(
                                `departments.inbox.reasons.${c.routing_reason as Reason}`,
                            )}
                        </TooltipContent>
                    )}
                </Tooltip>
            )}
            {c.access === 'read_only' && (
                <Badge
                    variant="outline"
                    className="h-4 px-1.5 text-[10px]"
                    data-testid="list-read-only"
                >
                    {t('departments.inbox.readOnly')}
                </Badge>
            )}
        </>
    );
}

/** Whether the member may take the conversation: open, nobody's, and of
 * one of their departments. */
export function canTake(ctx: InboxDepartments | null, c: Conversation) {
    return (
        !!ctx &&
        !c.assignee &&
        c.status === 'open' &&
        !!c.department &&
        c.access !== 'read_only' &&
        ctx.me.departments.includes(c.department.id)
    );
}

/** "Take" on a waiting conversation of the member's department. */
export function TakeButton({ c }: { c: Conversation }) {
    const t = useT();
    const ctx = useInboxDepartments();
    const [busy, start] = useTransition();
    if (!canTake(ctx, c)) return null;
    return (
        <Button
            size="sm"
            variant="outline"
            className="h-6 px-2 text-xs"
            disabled={busy}
            data-testid="take-conversation"
            onClick={() =>
                start(
                    async () => void notify(await takeConversationAction(c.id)),
                )
            }
        >
            {t('departments.inbox.take')}
        </Button>
    );
}
