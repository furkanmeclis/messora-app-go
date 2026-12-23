import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { PhoneNumber, Schemas, Template, User } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { TicketClient } from './ticket-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('tickets.title') };
}

/** One ticket: its state, history, notes, SLA and writing to the customer. */
export default async function TicketPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const me = await requirePermission('tickets.read');
    let ticket: Schemas['Ticket'];
    try {
        ticket = (await api<Schemas['Ticket']>(`/tickets/${id}`)).data;
    } catch (err) {
        if (
            err instanceof ApiError &&
            (err.status === 404 || err.status === 403)
        )
            notFound();
        throw err;
    }
    const [events, notes, sla, departments, users, numbers, templates] =
        await Promise.all([
            api<Schemas['TicketEvent'][]>(`/tickets/${id}/events`)
                .then((r) => r.data)
                .catch(() => [] as Schemas['TicketEvent'][]),
            api<Schemas['TicketNote'][]>(`/tickets/${id}/notes`)
                .then((r) => r.data)
                .catch(() => null),
            api<Schemas['SLAStatus']>(`/tickets/${id}/sla`)
                .then((r) => r.data)
                .catch(() => null),
            api<Schemas['Department'][]>('/departments')
                .then((r) => r.data)
                .catch(() => [] as Schemas['Department'][]),
            can(me, 'users.manage')
                ? api<User[]>('/users')
                      .then((r) => r.data.filter((u) => u.status === 'active'))
                      .catch(() => [] as User[])
                : Promise.resolve([] as User[]),
            api<PhoneNumber[]>('/channels/phone-numbers')
                .then((r) => r.data)
                .catch(() => [] as PhoneNumber[]),
            can(me, 'templates.read')
                ? api<Template[]>('/templates?status=APPROVED')
                      .then((r) => r.data)
                      .catch(() => [] as Template[])
                : Promise.resolve([] as Template[]),
        ]);
    return (
        <>
            <PageHeading
                title={`#${ticket.number} · ${ticket.subject}`}
                description={ticket.contact.name}
            />
            <TicketClient
                ticket={ticket}
                events={events}
                notes={notes}
                sla={sla}
                departments={departments.map((d) => ({
                    id: d.id,
                    code: d.code,
                    name: d.name,
                }))}
                users={users.map((u) => ({ id: u.id, name: u.name }))}
                me={{ id: me.user.id, name: me.user.name }}
                numbers={numbers}
                templates={templates}
                canManage={can(me, 'tickets.manage')}
                canReply={can(me, 'conversations.reply')}
            />
        </>
    );
}
