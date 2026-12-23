'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Ticket as TicketIcon } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import type { Conversation, Schemas } from '@/lib/types';
import {
    conversationTicketsAction,
    createTicketAction,
} from '../tickets/actions';

type Priority = Schemas['TicketPriority'];
const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];

/** "Open ticket" for the conversation, with its tickets (nothing while
 * the Tickets extension is not active). */
export function TicketButton({ c }: { c: Conversation }) {
    const t = useT();
    const [tickets, setTickets] = useState<Schemas['Ticket'][] | null>(null);
    const [open, setOpen] = useState(false);
    const [subject, setSubject] = useState('');
    const [priority, setPriority] = useState<Priority>('normal');
    const [busy, start] = useTransition();
    useEffect(() => {
        let live = true;
        void conversationTicketsAction(c.id).then((r) => {
            if (live) setTickets(r.ok ? r.data : null);
        });
        return () => {
            live = false;
        };
    }, [c.id]);
    if (tickets === null) return null;
    const create = () =>
        start(async () => {
            const r = await createTicketAction({
                subject: subject.trim(),
                priority,
                contact_id: c.contact.id,
                conversation_id: c.id,
            });
            if (notify(r)) {
                setTickets((x) => [r.data, ...(x ?? [])]);
                setSubject('');
            }
        });
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen(true)}
                data-testid="ticket-open"
            >
                <TicketIcon />
                {tickets.length > 0 ? tickets.length : t('tickets.new')}
            </Button>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('tickets.ofConversation')}</DialogTitle>
                </DialogHeader>
                {tickets.length > 0 && (
                    <ul className="space-y-1 text-sm">
                        {tickets.map((x) => (
                            <li key={x.id}>
                                <Link
                                    className="hover:underline"
                                    href={`/tickets/${x.id}`}
                                >
                                    #{x.number} · {x.subject}
                                </Link>{' '}
                                <span className="text-muted-foreground">
                                    {t(`tickets.statuses.${x.status}`)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                <div className="grid gap-2">
                    <Input
                        value={subject}
                        maxLength={200}
                        placeholder={t('tickets.fields.subject')}
                        onChange={(e) => setSubject(e.target.value)}
                    />
                    <Select
                        value={priority}
                        onValueChange={(v) => setPriority(v as Priority)}
                    >
                        <SelectTrigger
                            className="w-48"
                            aria-label={t('tickets.fields.priority')}
                        >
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
                </div>
                <DialogFooter>
                    <Button disabled={busy || !subject.trim()} onClick={create}>
                        {t('tickets.new')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
