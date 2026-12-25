'use client';

import Link from 'next/link';
import { MessageSquare, UserRound } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useLocale, useT } from '@/i18n/client';
import { windowLabel } from '@/lib/sla';
import type { Contact, InboxMessage, Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PersonAvatar } from '../../departments/person-avatar';
import { Section } from '../../settings/section';
import {
    ClockBadge,
    PRIORITIES,
    STATUSES,
    TicketPriorityLabel,
    TicketStatusLabel,
    type Priority,
    type Status,
} from '../ticket-ui';

type Ticket = Schemas['Ticket'];
type Ref = { id: string; name: string };
const NONE = '__none__';

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{label}</div>
            {children}
        </div>
    );
}

/** Status, priority, department and assignee; a change is saved at once. */
export function PropertiesCard({
    ticket,
    departments,
    people,
    disabled,
    onUpdate,
}: {
    ticket: Ticket;
    departments: Schemas['DepartmentRef'][];
    people: Ref[];
    disabled: boolean;
    onUpdate: (body: Schemas['UpdateTicketRequest']) => void;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const assignees = [...people];
    if (ticket.assignee && !people.some((p) => p.id === ticket.assignee?.id))
        assignees.unshift(ticket.assignee);
    return (
        <Section title={t('tickets.details')}>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
                <Field label={t('tickets.fields.status')}>
                    <Select
                        value={ticket.status}
                        disabled={disabled}
                        onValueChange={(v) => onUpdate({ status: v as Status })}
                    >
                        <SelectTrigger
                            className="w-full"
                            aria-label={t('tickets.fields.status')}
                            data-testid="ticket-status"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {STATUSES.map((s) => (
                                <SelectItem key={s} value={s}>
                                    <TicketStatusLabel status={s} />
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>
                <Field label={t('tickets.fields.priority')}>
                    <Select
                        value={ticket.priority}
                        disabled={disabled}
                        onValueChange={(v) =>
                            onUpdate({ priority: v as Priority })
                        }
                    >
                        <SelectTrigger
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
                </Field>
                {departments.length > 0 && (
                    <Field label={t('tickets.fields.department')}>
                        <Select
                            value={ticket.department?.id ?? NONE}
                            disabled={disabled}
                            onValueChange={(v) =>
                                onUpdate(
                                    v === NONE
                                        ? { clear_department: true }
                                        : { department_id: v },
                                )
                            }
                        >
                            <SelectTrigger
                                className="w-full"
                                aria-label={t('tickets.fields.department')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NONE}>
                                    {t('tickets.fields.noDepartment')}
                                </SelectItem>
                                {departments.map((d) => (
                                    <SelectItem key={d.id} value={d.id}>
                                        {d.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                )}
                <Field label={t('tickets.fields.assignee')}>
                    <Combobox
                        className="w-full"
                        aria-label={t('tickets.fields.assignee')}
                        value={ticket.assignee?.id ?? NONE}
                        disabled={disabled}
                        onValueChange={(v) => {
                            if (v === (ticket.assignee?.id ?? NONE)) return;
                            onUpdate(
                                v === NONE
                                    ? { clear_assignee: true }
                                    : { assignee_id: v },
                            );
                        }}
                        options={[
                            { value: NONE, label: t('tickets.fields.nobody') },
                            ...assignees.map((p) => ({
                                value: p.id,
                                label: p.name,
                            })),
                        ]}
                    />
                </Field>
            </div>
            <dl className="grid grid-cols-2 gap-3 border-t pt-4 text-xs">
                {(
                    [
                        [t('tickets.fields.created'), ticket.created_at],
                        [t('tickets.fields.updated'), ticket.updated_at],
                    ] as const
                ).map(([label, at]) => (
                    <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="mt-0.5 tabular-nums">
                            {formatDateTime(at)}
                        </dd>
                    </div>
                ))}
            </dl>
        </Section>
    );
}

/** The SLA clocks and the 24-hour window. */
export function TargetsCard({ sla }: { sla: Schemas['SLAStatus'] | null }) {
    const t = useT();
    const locale = useLocale();
    if (!sla) return null;
    const now = new Date();
    const left = sla.window?.open
        ? windowLabel(sla.window.expires_at, now, locale)
        : null;
    return (
        <Section title={t('sla.open')}>
            {sla.clocks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {sla.clocks.map((c) => (
                        <ClockBadge
                            key={c.id}
                            clock={c}
                            now={now}
                            locale={locale}
                        />
                    ))}
                </div>
            )}
            <p className="text-sm text-muted-foreground">
                {left ? t('sla.window', { when: left }) : t('sla.windowClosed')}
            </p>
        </Section>
    );
}

/** Who asked, and their other tickets. */
export function CustomerCard({
    ticket,
    contact,
    others,
}: {
    ticket: Ticket;
    contact: Contact | null;
    others: Ticket[];
}) {
    const t = useT();
    const name = ticket.contact.name || ticket.contact.phone || '—';
    return (
        <Section title={t('tickets.fields.contact')}>
            <div className="flex items-center gap-3">
                <PersonAvatar name={name} />
                <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-medium">{name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                        {[ticket.contact.phone, contact?.email]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                </div>
                {contact && (
                    <Button
                        variant="outline"
                        size="icon"
                        asChild
                        aria-label={t('inbox.panel.openContact')}
                    >
                        <Link href={`/contacts/${ticket.contact.id}`}>
                            <UserRound />
                        </Link>
                    </Button>
                )}
            </div>
            {others.length > 0 && (
                <div className="space-y-2 border-t pt-4">
                    <div className="text-xs text-muted-foreground">
                        {t('tickets.others')}
                    </div>
                    <ul className="space-y-2 text-sm">
                        {others.map((x) => (
                            <li key={x.id} className="flex items-center gap-2">
                                <Link
                                    href={`/tickets/${x.id}`}
                                    className="min-w-0 flex-1 truncate hover:underline"
                                >
                                    <span className="text-muted-foreground tabular-nums">
                                        #{x.number}
                                    </span>{' '}
                                    {x.subject}
                                </Link>
                                <TicketStatusLabel
                                    status={x.status}
                                    className="text-xs text-muted-foreground"
                                />
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Section>
    );
}

/** The end of the conversation the ticket belongs to. */
export function ConversationCard({
    id,
    messages,
    customer,
}: {
    id: string;
    messages: InboxMessage[];
    customer: string;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    // The API gives the newest first; read them like a conversation.
    const shown = [...messages].reverse();
    return (
        <Section title={t('tickets.lastMessages')}>
            {shown.length > 0 && (
                <ul className="space-y-3 text-sm">
                    {shown.map((m) => (
                        <li
                            key={m.id}
                            className={cn(
                                'rounded-xl px-3 py-2',
                                m.direction === 'inbound'
                                    ? 'mr-6 bg-muted'
                                    : 'ml-6 bg-primary/10',
                            )}
                        >
                            <p className="line-clamp-3 break-words">
                                {m.body || `[${m.type}]`}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {m.direction === 'inbound'
                                    ? `${customer} · `
                                    : ''}
                                {formatDateTime(
                                    m.direction === 'inbound'
                                        ? m.occurred_at
                                        : m.created_at,
                                )}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
            <Button variant="outline" className="w-full" asChild>
                <Link href={`/inbox?c=${id}`}>
                    <MessageSquare /> {t('tickets.openConversation')}
                </Link>
            </Button>
        </Section>
    );
}
