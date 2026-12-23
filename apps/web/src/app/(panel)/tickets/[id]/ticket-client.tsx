'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import { formatDue, windowLabel } from '@/lib/sla';
import type { PhoneNumber, Schemas, Template } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Row, Section } from '../../settings/section';
import {
    addTicketNoteAction,
    sendTicketMessageAction,
    updateTicketAction,
} from '../actions';
import { priorityVariant } from '../tickets-client';

type Ticket = Schemas['Ticket'];
type Status = Schemas['TicketStatus'];
type Priority = Schemas['TicketPriority'];
type Ref = { id: string; name: string };
const STATUSES: Status[] = [
    'open',
    'waiting_customer',
    'waiting_internal',
    'resolved',
    'closed',
];
const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];
const NONE = '__none__';

/** The ticket screen. */
export function TicketClient({
    ticket: initial,
    events,
    notes,
    sla,
    departments,
    users,
    me,
    numbers,
    templates,
    canManage,
    canReply,
}: {
    ticket: Ticket;
    events: Schemas['TicketEvent'][];
    /** null without the notes extension. */
    notes: Schemas['TicketNote'][] | null;
    sla: Schemas['SLAStatus'] | null;
    departments: Schemas['DepartmentRef'][];
    users: Ref[];
    me: Ref;
    numbers: PhoneNumber[];
    templates: Template[];
    canManage: boolean;
    canReply: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const [ticket, setTicket] = useState(initial);
    const [busy, start] = useTransition();
    const people = new Map<string, string>([
        [me.id, me.name],
        ...users.map((u) => [u.id, u.name] as [string, string]),
    ]);
    if (ticket.assignee) people.set(ticket.assignee.id, ticket.assignee.name);
    const update = (body: Schemas['UpdateTicketRequest']) =>
        start(async () => {
            const r = await updateTicketAction(ticket.id, body);
            if (notify(r)) setTicket(r.data);
        });
    const now = new Date();
    const win = sla?.window ?? null;
    const windowOpen = !!win?.open;
    return (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
            <div className="space-y-6">
                <Section title={t('tickets.title')}>
                    <Row label={t('tickets.fields.status')}>
                        <Select
                            value={ticket.status}
                            disabled={!canManage || busy}
                            onValueChange={(v) =>
                                update({ status: v as Status })
                            }
                        >
                            <SelectTrigger
                                className="w-60"
                                data-testid="ticket-status"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STATUSES.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {t(`tickets.statuses.${s}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Row>
                    <Row label={t('tickets.fields.priority')}>
                        <Select
                            value={ticket.priority}
                            disabled={!canManage || busy}
                            onValueChange={(v) =>
                                update({ priority: v as Priority })
                            }
                        >
                            <SelectTrigger className="w-60">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {PRIORITIES.map((p) => (
                                    <SelectItem key={p} value={p}>
                                        {t(`tickets.priorities.${p}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Row>
                    {departments.length > 0 && (
                        <Row label={t('tickets.fields.department')}>
                            <Select
                                value={ticket.department?.id ?? NONE}
                                disabled={!canManage || busy}
                                onValueChange={(v) =>
                                    update(
                                        v === NONE
                                            ? { clear_department: true }
                                            : { department_id: v },
                                    )
                                }
                            >
                                <SelectTrigger className="w-60">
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
                        </Row>
                    )}
                    <Row label={t('tickets.fields.assignee')}>
                        <Select
                            value={ticket.assignee?.id ?? NONE}
                            disabled={!canManage || busy}
                            onValueChange={(v) =>
                                update(
                                    v === NONE
                                        ? { clear_assignee: true }
                                        : { assignee_id: v },
                                )
                            }
                        >
                            <SelectTrigger className="w-60">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NONE}>
                                    {t('tickets.fields.nobody')}
                                </SelectItem>
                                {[...people].map(([id, name]) => (
                                    <SelectItem key={id} value={id}>
                                        {name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Row>
                    {ticket.conversation_id && (
                        <Link
                            className="text-sm underline"
                            href={`/inbox?c=${ticket.conversation_id}`}
                        >
                            {t('nav.inbox')}
                        </Link>
                    )}
                </Section>
                {canReply && (
                    <WriteToCustomer
                        ticket={ticket}
                        windowOpen={windowOpen}
                        numbers={numbers}
                        templates={templates}
                    />
                )}
                {notes !== null && <Notes ticket={ticket} notes={notes} />}
            </div>
            <aside className="space-y-6">
                <Section title={t('sla.open')}>
                    <div className="flex flex-wrap gap-1.5">
                        <Badge variant={priorityVariant(ticket.priority)}>
                            {t(`tickets.priorities.${ticket.priority}`)}
                        </Badge>
                        {(sla?.clocks ?? []).map((c) => (
                            <ClockBadge
                                key={c.id}
                                clock={c}
                                now={now}
                                locale={locale}
                            />
                        ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {windowOpen && windowLabel(win?.expires_at, now, locale)
                            ? t('sla.window', {
                                  when:
                                      windowLabel(
                                          win?.expires_at,
                                          now,
                                          locale,
                                      ) ?? '',
                              })
                            : t('sla.windowClosed')}
                    </p>
                </Section>
                <Section title={t('tickets.events.title')}>
                    <ol className="space-y-2 text-sm">
                        {events.map((e) => (
                            <li key={e.id}>
                                <span className="font-medium">
                                    {e.actor?.name ??
                                        t('tickets.events.system')}
                                </span>{' '}
                                {t(`tickets.events.${e.kind}`)}
                                <div className="text-xs text-muted-foreground">
                                    {new Date(e.created_at).toLocaleString(
                                        locale,
                                    )}
                                </div>
                            </li>
                        ))}
                    </ol>
                </Section>
            </aside>
        </div>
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
    if (clock.breached) {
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

function WriteToCustomer({
    ticket,
    windowOpen,
    numbers,
    templates,
}: {
    ticket: Ticket;
    windowOpen: boolean;
    numbers: PhoneNumber[];
    templates: Template[];
}) {
    const t = useT();
    const [text, setText] = useState('');
    const [template, setTemplate] = useState('');
    const [number, setNumber] = useState(numbers[0]?.id ?? '');
    const [busy, start] = useTransition();
    const chosen = templates.find((x) => x.id === template);
    const send = () =>
        start(async () => {
            const message: Schemas['ReplyRequest'] =
                windowOpen && text.trim()
                    ? { type: 'text', text: { body: text.trim() } }
                    : {
                          type: 'template',
                          template: {
                              name: chosen?.name ?? '',
                              language: chosen?.language ?? '',
                          },
                      };
            const r = await sendTicketMessageAction(ticket.id, {
                message,
                ...(!ticket.conversation_id && number
                    ? { phone_number_id: number }
                    : {}),
            });
            if (notify(r)) {
                setText('');
                setTemplate('');
            }
        });
    return (
        <Section title={t('tickets.write.title')}>
            {!ticket.conversation_id && numbers.length > 0 && (
                <Row label={t('tickets.write.number')}>
                    <Select value={number} onValueChange={setNumber}>
                        <SelectTrigger className="w-60">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {numbers.map((n) => (
                                <SelectItem key={n.id} value={n.id}>
                                    {n.display_phone_number}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Row>
            )}
            {windowOpen ? (
                <Textarea
                    value={text}
                    rows={3}
                    maxLength={4096}
                    placeholder={t('tickets.write.text')}
                    onChange={(e) => setText(e.target.value)}
                />
            ) : (
                <>
                    <p className="text-sm text-muted-foreground">
                        {t('tickets.write.windowClosed')}
                    </p>
                    <Select value={template} onValueChange={setTemplate}>
                        <SelectTrigger
                            className="w-72"
                            aria-label={t('tickets.write.template')}
                        >
                            <SelectValue
                                placeholder={t('tickets.write.template')}
                            />
                        </SelectTrigger>
                        <SelectContent>
                            {templates.map((x) => (
                                <SelectItem key={x.id} value={x.id}>
                                    {x.name} · {x.language}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </>
            )}
            <Button
                disabled={busy || (windowOpen ? !text.trim() : !chosen)}
                onClick={send}
                data-testid="ticket-send"
            >
                {t('tickets.write.send')}
            </Button>
        </Section>
    );
}

function Notes({
    ticket,
    notes,
}: {
    ticket: Ticket;
    notes: Schemas['TicketNote'][];
}) {
    const t = useT();
    const locale = useLocale();
    const [body, setBody] = useState('');
    const [busy, start] = useTransition();
    const add = () =>
        start(async () => {
            if (notify(await addTicketNoteAction(ticket.id, body.trim())))
                setBody('');
        });
    return (
        <Section title={t('tickets.notes.title')}>
            {notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('tickets.notes.empty')}
                </p>
            ) : (
                <ul className="space-y-3">
                    {notes.map((n) => (
                        <li
                            key={n.id}
                            className="rounded-lg border p-3 text-sm"
                        >
                            <p className="whitespace-pre-wrap">{n.body}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {n.author?.name ?? '—'} ·{' '}
                                {new Date(n.created_at).toLocaleString(locale)}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
            <Textarea
                value={body}
                rows={2}
                maxLength={4000}
                onChange={(e) => setBody(e.target.value)}
            />
            <Button
                variant="outline"
                disabled={busy || !body.trim()}
                onClick={add}
            >
                {t('tickets.notes.add')}
            </Button>
        </Section>
    );
}
