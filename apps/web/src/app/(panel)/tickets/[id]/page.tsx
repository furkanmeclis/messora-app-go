import { NotInstalled } from '../../departments/not-installed';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type {
    Contact,
    Conversation,
    InboxMessage,
    PhoneNumber,
    Schemas,
    Template,
    User,
} from '@/lib/types';
import { TicketClient } from './ticket-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('tickets.title') };
}

/** data of a call, or a fallback when it fails (a missing right or an
 * extension that is off must not take the ticket away). */
const soft = <T, F>(call: Promise<{ data: T }>, fallback: F): Promise<T | F> =>
    call.then((r) => r.data).catch(() => fallback);

/** The approved templates each sending number can use. */
async function loadTemplates(accounts: string[]) {
    const lists = await Promise.all(
        [...new Set(accounts)].map(async (id) => ({
            id,
            templates: await soft(
                api<Template[]>(`/templates?status=APPROVED&account_id=${id}`),
                [] as Template[],
            ),
        })),
    );
    return Object.fromEntries(lists.map((l) => [l.id, l.templates]));
}

/** One ticket: its state, history, notes, SLA and writing to the customer. */
export default async function TicketPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const me = await requirePermission('tickets.read');
    const t = await getT();
    let ticket: Schemas['Ticket'];
    try {
        ticket = (await api<Schemas['Ticket']>(`/tickets/${id}`)).data;
    } catch (err) {
        if (err instanceof ApiError && err.code === 'EXTENSION_NOT_ACTIVE')
            return <NotInstalled />;
        if (err instanceof ApiError && [403, 404, 422].includes(err.status))
            notFound();
        throw err;
    }
    const canReply = can(me, 'conversations.reply');
    const conv = ticket.conversation_id;
    const [
        events,
        notes,
        sla,
        departments,
        users,
        members,
        numbers,
        conversation,
        messages,
        contact,
        others,
    ] = await Promise.all([
        soft(api<Schemas['TicketEvent'][]>(`/tickets/${id}/events`), []),
        soft(api<Schemas['TicketNote'][]>(`/tickets/${id}/notes`), null),
        soft(api<Schemas['SLAStatus']>(`/tickets/${id}/sla`), null),
        soft(api<Schemas['Department'][]>('/departments'), []),
        can(me, 'users.manage')
            ? soft(api<User[]>('/users'), [] as User[])
            : ([] as User[]),
        // Without the users right, the people of the ticket's department
        // can still be chosen.
        ticket.department
            ? soft(
                  api<Schemas['DepartmentPresence'][]>(
                      `/departments/${ticket.department.id}/presence`,
                  ),
                  [] as Schemas['DepartmentPresence'][],
              )
            : ([] as Schemas['DepartmentPresence'][]),
        soft(api<PhoneNumber[]>('/channels/phone-numbers'), []),
        conv ? soft(api<Conversation>(`/conversations/${conv}`), null) : null,
        conv
            ? soft(
                  api<InboxMessage[]>(
                      `/conversations/${conv}/messages?limit=5`,
                  ),
                  [] as InboxMessage[],
              )
            : ([] as InboxMessage[]),
        can(me, 'contacts.read')
            ? soft(api<Contact>(`/contacts/${ticket.contact.id}`), null)
            : null,
        soft(
            api<Schemas['Ticket'][]>(
                `/tickets?contact_id=${ticket.contact.id}&limit=6`,
            ),
            [] as Schemas['Ticket'][],
        ),
    ]);
    const senders = conversation
        ? [
              {
                  id: conversation.phone_number.id,
                  account_id: conversation.phone_number.account_id,
                  label: conversation.phone_number.display_phone_number,
              },
          ]
        : numbers.map((n) => ({
              id: n.id,
              account_id: n.account_id,
              label: n.display_phone_number,
          }));
    const templates =
        canReply && can(me, 'templates.read')
            ? await loadTemplates(senders.map((s) => s.account_id))
            : {};
    const people = new Map<string, string>([[me.user.id, me.user.name]]);
    for (const u of users) if (u.status === 'active') people.set(u.id, u.name);
    for (const m of members) people.set(m.user_id, m.name);
    return (
        <>
            <Link
                href="/tickets"
                className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" /> {t('tickets.title')}
            </Link>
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
                people={[...people].map(([pid, name]) => ({ id: pid, name }))}
                senders={senders}
                templates={templates}
                messages={messages}
                contact={contact}
                optedOut={!!conversation?.contact.opted_out}
                others={others.filter((x) => x.id !== ticket.id).slice(0, 5)}
                canManage={can(me, 'tickets.manage')}
                canReply={canReply}
            />
        </>
    );
}
