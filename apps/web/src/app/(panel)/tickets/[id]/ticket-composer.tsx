'use client';

import { useState, useTransition } from 'react';
import { MessageSquare, Send, StickyNote } from 'lucide-react';
import { RichTextEditor } from '@/components/editor';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { SampleContact } from '@/lib/templates';
import type { Contact, Schemas, Template } from '@/lib/types';
import { TemplateComposer } from '../../inbox/template-composer';
import { addTicketNoteAction, sendTicketMessageAction } from '../actions';

type Ticket = Schemas['Ticket'];
export type Sender = { id: string; account_id: string; label: string };

/** Notes for the team and messages to the customer, under the history. */
export function TicketComposer({
    ticket,
    canNote,
    canReply,
    windowOpen,
    senders,
    templates,
    contact,
    optedOut,
}: {
    ticket: Ticket;
    canNote: boolean;
    canReply: boolean;
    windowOpen: boolean;
    senders: Sender[];
    templates: Record<string, Template[]>;
    contact: Contact | null;
    optedOut: boolean;
}) {
    const t = useT();
    if (!canNote && !canReply) return null;
    return (
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
            <Tabs defaultValue={canNote ? 'note' : 'message'}>
                <TabsList>
                    {canNote && (
                        <TabsTrigger value="note">
                            <StickyNote /> {t('tickets.notes.one')}
                        </TabsTrigger>
                    )}
                    {canReply && (
                        <TabsTrigger value="message" data-testid="ticket-reply">
                            <MessageSquare /> {t('tickets.write.title')}
                        </TabsTrigger>
                    )}
                </TabsList>
                {canNote && (
                    <TabsContent value="note" className="mt-3">
                        <NoteForm ticket={ticket} />
                    </TabsContent>
                )}
                {canReply && (
                    <TabsContent value="message" className="mt-3">
                        <MessageForm
                            ticket={ticket}
                            windowOpen={windowOpen}
                            senders={senders}
                            templates={templates}
                            contact={contact}
                            optedOut={optedOut}
                        />
                    </TabsContent>
                )}
            </Tabs>
        </section>
    );
}

const MAX_NOTE = 4000;

function NoteForm({ ticket }: { ticket: Ticket }) {
    const t = useT();
    const [body, setBody] = useState('');
    // The editor keeps its own state: a new key empties it.
    const [round, setRound] = useState(0);
    const [audience, setAudience] =
        useState<Schemas['NoteAudience']>('company');
    const [busy, start] = useTransition();
    const to = ticket.department ? audience : 'company';
    const add = () =>
        start(async () => {
            const r = await addTicketNoteAction(ticket.id, body.trim(), to);
            if (notify(r)) {
                setBody('');
                setRound((n) => n + 1);
            }
        });
    return (
        <div className="space-y-3">
            <RichTextEditor
                key={round}
                value={body}
                onChange={setBody}
                variant="compact"
                maxLength={MAX_NOTE}
                ariaLabel={t('tickets.notes.one')}
                placeholder={t('tickets.notes.placeholder')}
                testId="ticket-note-editor"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
                {ticket.department ? (
                    <Select
                        value={audience}
                        onValueChange={(v) =>
                            setAudience(v as Schemas['NoteAudience'])
                        }
                    >
                        <SelectTrigger
                            size="sm"
                            aria-label={t('tickets.notes.audience')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="company">
                                {t('tickets.notes.everyone')}
                            </SelectItem>
                            <SelectItem value="department">
                                {t('tickets.notes.onlyDepartment', {
                                    name: ticket.department.name,
                                })}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                ) : (
                    <span className="text-xs text-muted-foreground">
                        {t('tickets.notes.everyone')}
                    </span>
                )}
                <Button
                    disabled={
                        busy || !body.trim() || body.trim().length > MAX_NOTE
                    }
                    onClick={add}
                    data-testid="ticket-add-note"
                >
                    {t('tickets.notes.add')}
                </Button>
            </div>
        </div>
    );
}

function MessageForm({
    ticket,
    windowOpen,
    senders,
    templates,
    contact,
    optedOut,
}: {
    ticket: Ticket;
    windowOpen: boolean;
    senders: Sender[];
    templates: Record<string, Template[]>;
    contact: Contact | null;
    optedOut: boolean;
}) {
    const t = useT();
    const [text, setText] = useState('');
    const [number, setNumber] = useState(senders[0]?.id ?? '');
    const [busy, start] = useTransition();
    const sender = senders.find((s) => s.id === number) ?? senders[0];
    const send = (message: Schemas['ReplyRequest'], done: () => void) =>
        start(async () => {
            const r = await sendTicketMessageAction(ticket.id, {
                message,
                ...(!ticket.conversation_id && sender
                    ? { phone_number_id: sender.id }
                    : {}),
            });
            if (notify(r)) done();
        });
    if (!sender) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('tickets.write.noNumber')}
            </p>
        );
    }
    const sample: SampleContact = contact
        ? { ...contact, name: contact.name || contact.profile_name }
        : {
              name: ticket.contact.name,
              phone: ticket.contact.phone ?? undefined,
          };
    return (
        <div className="space-y-3">
            {!ticket.conversation_id && senders.length > 1 && (
                <Select value={sender.id} onValueChange={setNumber}>
                    <SelectTrigger aria-label={t('tickets.write.number')}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {senders.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                                {s.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            {windowOpen ? (
                <>
                    <Textarea
                        value={text}
                        rows={4}
                        maxLength={4096}
                        aria-label={t('tickets.write.text')}
                        placeholder={t('tickets.write.text')}
                        onChange={(e) => setText(e.target.value)}
                    />
                    <div className="flex justify-end">
                        <Button
                            disabled={busy || !text.trim()}
                            data-testid="ticket-send"
                            onClick={() =>
                                send(
                                    {
                                        type: 'text',
                                        text: { body: text.trim() },
                                    },
                                    () => setText(''),
                                )
                            }
                        >
                            <Send /> {t('tickets.write.send')}
                        </Button>
                    </div>
                </>
            ) : (
                <>
                    <p className="text-sm text-muted-foreground">
                        {t('tickets.write.windowClosed')}
                    </p>
                    <TemplateComposer
                        key={sender.account_id}
                        phoneNumberId={sender.id}
                        optedOut={optedOut}
                        templates={templates[sender.account_id] ?? []}
                        contact={sample}
                        contactId={contact?.id}
                        pending={busy}
                        onSend={(template, done) =>
                            send({ type: 'template', template }, done)
                        }
                    />
                </>
            )}
        </div>
    );
}
