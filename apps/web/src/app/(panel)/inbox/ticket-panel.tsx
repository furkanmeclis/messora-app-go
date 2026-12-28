'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus, Ticket as TicketIcon } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import type { Conversation, Schemas } from '@/lib/types';
import { createTicketAction, updateTicketAction } from '../tickets/actions';
import {
    PRIORITIES,
    STATUSES,
    TicketPriorityLabel,
    TicketStatusLabel,
    type Priority,
    type Status,
} from '../tickets/ticket-ui';

type Ticket = Schemas['Ticket'];

/** The conversation's tickets beside it: read, move on and open one
 * without leaving the thread. */
export function TicketPanel({
    c,
    tickets,
    canManage,
}: {
    c: Conversation;
    tickets: Ticket[];
    canManage: boolean;
}) {
    const t = useT();
    const [adding, setAdding] = useState(false);
    const form = canManage && (adding || tickets.length === 0);
    return (
        <div className="space-y-4" data-testid="ticket-panel">
            {tickets.length === 0 && (
                <Empty className="p-4">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <TicketIcon />
                        </EmptyMedia>
                        <EmptyTitle>{t('inbox.tickets.none')}</EmptyTitle>
                        <EmptyDescription>
                            {t('inbox.tickets.noneHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            )}
            {form ? (
                <NewTicket
                    c={c}
                    onDone={() => setAdding(false)}
                    onCancel={
                        tickets.length > 0 ? () => setAdding(false) : undefined
                    }
                />
            ) : (
                canManage && (
                    <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setAdding(true)}
                    >
                        <Plus /> {t('tickets.new')}
                    </Button>
                )
            )}
            {tickets.length > 0 && (
                <ul className="space-y-3">
                    {tickets.map((x) => (
                        <TicketCard
                            key={x.id}
                            ticket={x}
                            canManage={canManage}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}

function TicketCard({
    ticket,
    canManage,
}: {
    ticket: Ticket;
    canManage: boolean;
}) {
    const t = useT();
    const [busy, start] = useTransition();
    const closed = ticket.status === 'closed';
    const update = (body: Schemas['UpdateTicketRequest']) =>
        start(async () => {
            notify(await updateTicketAction(ticket.id, body));
        });
    return (
        <li
            className="space-y-3 rounded-xl border bg-card p-3"
            data-testid="ticket-card"
        >
            <Link
                href={`/tickets/${ticket.id}`}
                prefetch={false}
                className="group flex items-start gap-2 text-sm"
            >
                <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted-foreground tabular-nums">
                        #{ticket.number}
                    </span>
                    <span className="line-clamp-2 font-medium group-hover:underline">
                        {ticket.subject}
                    </span>
                </span>
                <ArrowUpRight
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                />
            </Link>
            {canManage ? (
                <div className="grid gap-2">
                    <Select
                        value={ticket.status}
                        disabled={busy}
                        onValueChange={(v) => update({ status: v as Status })}
                    >
                        <SelectTrigger
                            size="sm"
                            className="w-full"
                            aria-label={t('tickets.fields.status')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {/* A closed ticket can only be opened again. */}
                            {STATUSES.filter(
                                (s) =>
                                    !closed || s === 'closed' || s === 'open',
                            ).map((s) => (
                                <SelectItem key={s} value={s}>
                                    <TicketStatusLabel status={s} />
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <PrioritySelect
                        value={ticket.priority}
                        disabled={busy || closed}
                        onChange={(priority) => update({ priority })}
                    />
                </div>
            ) : (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <TicketStatusLabel status={ticket.status} />
                    <TicketPriorityLabel priority={ticket.priority} />
                </div>
            )}
            <p className="text-xs text-muted-foreground">
                {[
                    ticket.department?.name,
                    ticket.assignee?.name ?? t('tickets.fields.nobody'),
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
        </li>
    );
}

function PrioritySelect({
    value,
    disabled,
    onChange,
}: {
    value: Priority;
    disabled?: boolean;
    onChange: (p: Priority) => void;
}) {
    const t = useT();
    return (
        <Select
            value={value}
            disabled={disabled}
            onValueChange={(v) => onChange(v as Priority)}
        >
            <SelectTrigger
                size="sm"
                className="w-full"
                aria-label={t('tickets.fields.priority')}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                        <TicketPriorityLabel priority={p} />
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function NewTicket({
    c,
    onDone,
    onCancel,
}: {
    c: Conversation;
    onDone: () => void;
    onCancel?: () => void;
}) {
    const t = useT();
    const [subject, setSubject] = useState('');
    const [priority, setPriority] = useState<Priority>('normal');
    const [busy, start] = useTransition();
    return (
        <form
            className="space-y-3 rounded-xl border bg-muted/40 p-3"
            onSubmit={(e) => {
                e.preventDefault();
                if (!subject.trim()) return;
                start(async () => {
                    const r = await createTicketAction({
                        subject: subject.trim(),
                        priority,
                        contact_id: c.contact.id,
                        conversation_id: c.id,
                    });
                    if (!notify(r)) return;
                    setSubject('');
                    onDone();
                });
            }}
        >
            <div className="space-y-1.5">
                <Label htmlFor="ticket-subject">
                    {t('tickets.fields.subject')}
                </Label>
                <Input
                    id="ticket-subject"
                    value={subject}
                    maxLength={200}
                    placeholder={t('inbox.tickets.subjectHint')}
                    onChange={(e) => setSubject(e.target.value)}
                />
            </div>
            <PrioritySelect value={priority} onChange={setPriority} />
            <div className="flex justify-end gap-2">
                {onCancel && (
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={onCancel}
                    >
                        {t('common.cancel')}
                    </Button>
                )}
                <Button
                    type="submit"
                    size="sm"
                    disabled={busy || !subject.trim()}
                    data-testid="ticket-create"
                >
                    {t('tickets.new')}
                </Button>
            </div>
        </form>
    );
}
