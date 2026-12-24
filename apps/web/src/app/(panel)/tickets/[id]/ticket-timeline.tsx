'use client';

import {
    ArrowRight,
    Building2,
    CircleDot,
    Flag,
    Link2,
    Pencil,
    Plus,
    Send,
    StickyNote,
    UserRound,
} from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Markdown } from '@/components/support/markdown';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import { changeOf, ticketTimeline } from '@/lib/ticket-timeline';
import type { Schemas } from '@/lib/types';
import { PersonAvatar } from '../../departments/person-avatar';
import {
    TicketPriorityLabel,
    TicketStatusLabel,
    type Priority,
    type Status,
} from '../ticket-ui';

type Event = Schemas['TicketEvent'];

const ICONS = {
    created: Plus,
    status_changed: CircleDot,
    priority_changed: Flag,
    assignee_changed: UserRound,
    department_changed: Building2,
    archive_moved: Building2,
    subject_changed: Pencil,
    messages_linked: Link2,
    message_sent: Send,
    note_added: StickyNote,
} as const;

/** Everything that happened on the ticket, notes included, oldest first. */
export function TicketTimeline({
    events,
    notes,
    names,
}: {
    events: Event[];
    notes: Schemas['TicketNote'][];
    /** People and departments by id. */
    names: Map<string, string>;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const items = ticketTimeline(events, notes);
    return (
        <ol className="relative space-y-5" data-testid="ticket-timeline">
            {items.map((item, i) => {
                const last = i === items.length - 1;
                const line = !last && (
                    <span
                        aria-hidden
                        className="absolute top-8 -bottom-5 left-4 w-px bg-border"
                    />
                );
                if (item.kind === 'note') {
                    const n = item.note;
                    const author = n.author?.name ?? '—';
                    return (
                        <li
                            key={`n-${n.id}`}
                            className="relative flex gap-3"
                            data-testid="ticket-note"
                        >
                            {line}
                            <PersonAvatar name={author} className="z-10" />
                            <div className="min-w-0 flex-1 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
                                <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                    <span className="font-medium text-foreground">
                                        {author}
                                    </span>
                                    {formatDateTime(n.created_at)}
                                    {n.audience === 'department' && (
                                        <Badge variant="outline">
                                            {t('tickets.notes.onlyDepartment', {
                                                name: n.department?.name ?? '',
                                            })}
                                        </Badge>
                                    )}
                                </div>
                                <Markdown text={n.body} />
                            </div>
                        </li>
                    );
                }
                const Icon = ICONS[item.event.kind];
                return (
                    <li
                        key={`e-${item.id}`}
                        className="relative flex gap-3 text-sm"
                    >
                        {line}
                        <span
                            aria-hidden
                            className="z-10 flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground"
                        >
                            <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1 pt-1.5">
                            <span className="font-medium">
                                {item.event.actor?.name ??
                                    t('tickets.events.system')}
                            </span>{' '}
                            {t(`tickets.events.${item.event.kind}`)}{' '}
                            <span className="text-xs whitespace-nowrap text-muted-foreground">
                                · {formatDateTime(item.at)}
                            </span>
                            <Change event={item.event} names={names} />
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

/** "Open → Resolved" under a change. */
function Change({
    event,
    names,
}: {
    event: Event;
    names: Map<string, string>;
}) {
    const t = useT();
    const c = changeOf(event);
    if (!c) return null;
    const show = (v: string | null) => {
        switch (event.kind) {
            case 'status_changed':
                return v && <TicketStatusLabel status={v as Status} />;
            case 'priority_changed':
                return v && <TicketPriorityLabel priority={v as Priority} />;
            case 'assignee_changed':
                return v
                    ? (names.get(v) ?? t('tickets.events.someone'))
                    : t('tickets.fields.nobody');
            case 'subject_changed':
                return v;
            default:
                return v
                    ? (names.get(v) ?? '—')
                    : t('tickets.fields.noDepartment');
        }
    };
    return (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground [&_svg]:size-3.5">
            {show(c.from)}
            <ArrowRight aria-hidden />
            <span className="text-foreground">{show(c.to)}</span>
        </div>
    );
}
