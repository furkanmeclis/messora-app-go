'use client';

import { useState, useTransition } from 'react';
import { Check, Pencil, RotateCcw } from 'lucide-react';
import { notify } from '@/components/notify';
import {
    RESYNCED,
    useDebouncedRefresh,
    useRealtimeChannel,
    useRealtimeEvents,
} from '@/components/realtime';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { useT } from '@/i18n/client';
import type { Contact, InboxMessage, Schemas, Template } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { Section } from '../../settings/section';
import { updateTicketAction } from '../actions';
import { TicketComposer, type Sender } from './ticket-composer';
import {
    ConversationCard,
    CustomerCard,
    PropertiesCard,
    TargetsCard,
} from './ticket-side';
import { TicketTimeline } from './ticket-timeline';

type Ticket = Schemas['Ticket'];
type Ref = { id: string; name: string };

/** The ticket screen: what happened and what to answer on the left, the
 * ticket's facts beside it. */
export function TicketClient({
    ticket,
    events,
    notes,
    sla,
    departments,
    people,
    senders,
    templates,
    messages,
    contact,
    optedOut,
    others,
    canManage,
    canReply,
}: {
    ticket: Ticket;
    events: Schemas['TicketEvent'][];
    /** null without the notes extension. */
    notes: Schemas['TicketNote'][] | null;
    sla: Schemas['SLAStatus'] | null;
    departments: Schemas['DepartmentRef'][];
    people: Ref[];
    senders: Sender[];
    /** Approved templates by WhatsApp account. */
    templates: Record<string, Template[]>;
    messages: InboxMessage[];
    contact: Contact | null;
    optedOut: boolean;
    others: Ticket[];
    canManage: boolean;
    canReply: boolean;
}) {
    const t = useT();
    const [busy, start] = useTransition();
    const refresh = useDebouncedRefresh();
    // Tickets have no events of their own; what the customer writes and
    // what the team sends arrives on the conversation's channel.
    const channel = ticket.conversation_id
        ? `conversation:${ticket.conversation_id}`
        : undefined;
    useRealtimeChannel(channel);
    useRealtimeEvents((c, e) => {
        if (
            c === channel &&
            (e.type === 'message.created' ||
                e.type === 'conversation.updated' ||
                e.type === RESYNCED)
        )
            refresh();
    });
    const update = (body: Schemas['UpdateTicketRequest']) =>
        start(async () => {
            notify(await updateTicketAction(ticket.id, body));
        });
    const names = new Map(people.map((p) => [p.id, p.name]));
    if (ticket.assignee) names.set(ticket.assignee.id, ticket.assignee.name);
    for (const d of departments) names.set(d.id, d.name);
    if (ticket.department)
        names.set(ticket.department.id, ticket.department.name);
    const closed = ticket.status === 'closed';
    const done = closed || ticket.status === 'resolved';
    return (
        <>
            <PageHeading
                title={ticket.subject}
                description={`#${ticket.number} · ${ticket.contact.name || (ticket.contact.phone ?? '')}`}
                actions={
                    canManage && (
                        <>
                            {!closed && (
                                <EditSubject
                                    key={ticket.subject}
                                    subject={ticket.subject}
                                    busy={busy}
                                    onSave={(subject) => update({ subject })}
                                />
                            )}
                            {ticket.status === 'resolved' && (
                                <Button
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => update({ status: 'closed' })}
                                >
                                    {t('tickets.actions.close')}
                                </Button>
                            )}
                            {done ? (
                                <Button
                                    variant={closed ? 'default' : 'outline'}
                                    disabled={busy}
                                    onClick={() => update({ status: 'open' })}
                                >
                                    <RotateCcw /> {t('tickets.actions.reopen')}
                                </Button>
                            ) : (
                                <Button
                                    disabled={busy}
                                    onClick={() =>
                                        update({ status: 'resolved' })
                                    }
                                >
                                    <Check /> {t('tickets.actions.resolve')}
                                </Button>
                            )}
                        </>
                    )
                }
            />
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
                <div className="order-2 min-w-0 space-y-6 lg:order-1">
                    <Section title={t('tickets.events.title')}>
                        <TicketTimeline
                            events={events}
                            notes={notes ?? []}
                            names={names}
                        />
                    </Section>
                    <TicketComposer
                        ticket={ticket}
                        canNote={notes !== null}
                        canReply={canReply}
                        windowOpen={!!sla?.window?.open}
                        senders={senders}
                        templates={templates}
                        contact={contact}
                        optedOut={optedOut}
                    />
                </div>
                {/* On a phone: the details, then the history, then the rest. */}
                <aside className="contents lg:order-2 lg:block lg:space-y-6">
                    <div className="order-1">
                        <PropertiesCard
                            ticket={ticket}
                            departments={departments}
                            people={people}
                            disabled={!canManage || busy || closed}
                            onUpdate={update}
                        />
                    </div>
                    <div className="order-3 min-w-0 space-y-6">
                        <TargetsCard sla={sla} />
                        <CustomerCard
                            ticket={ticket}
                            contact={contact}
                            others={others}
                        />
                        {ticket.conversation_id && (
                            <ConversationCard
                                id={ticket.conversation_id}
                                messages={messages}
                                customer={ticket.contact.name}
                            />
                        )}
                    </div>
                </aside>
            </div>
        </>
    );
}

function EditSubject({
    subject,
    busy,
    onSave,
}: {
    subject: string;
    busy: boolean;
    onSave: (subject: string) => void;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState(subject);
    const next = text.trim();
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('tickets.actions.editSubject')}
                >
                    <Pencil />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80">
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!next || next === subject) return;
                        setOpen(false);
                        onSave(next);
                    }}
                >
                    <Input
                        autoFocus
                        aria-label={t('tickets.fields.subject')}
                        value={text}
                        maxLength={200}
                        onChange={(e) => setText(e.target.value)}
                    />
                    <div className="flex justify-end">
                        <Button
                            size="sm"
                            type="submit"
                            disabled={busy || !next || next === subject}
                        >
                            {t('common.save')}
                        </Button>
                    </div>
                </form>
            </PopoverContent>
        </Popover>
    );
}
