import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LifeBuoy } from 'lucide-react';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { AdminTicket } from './ticket-admin-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.admin.inbox.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A ticket in the platform admin panel: thread, internal notes, changes. */
export default async function AdminTicketPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    if (!UUID.test(id)) notFound();
    let ticket: Schemas['PlatformSupportTicketDetail'];
    try {
        ticket = (
            await papi<Schemas['PlatformSupportTicketDetail']>(
                `/platform/support/tickets/${id}`,
            )
        ).data;
    } catch (e) {
        if (e instanceof ApiError && e.status === 404) notFound();
        throw e;
    }
    const [settings, admins, canned, siblings] = await Promise.all([
        papi<Schemas['SupportSettings']>('/platform/support/settings').then(
            (r) => r.data,
        ),
        papi<Schemas['SupportPerson'][]>('/platform/support/admins').then(
            (r) => r.data,
        ),
        papi<Schemas['CannedResponse'][]>(
            '/platform/support/canned-responses',
        ).then((r) => r.data),
        // Merging stays within one company (or among e-mail tickets).
        papi<Schemas['PlatformSupportTicketList']>(
            ticket.tenant
                ? `/platform/support/tickets?tenant_id=${ticket.tenant.id}`
                : '/platform/support/tickets?source=email',
        ).then((r) =>
            r.data.tickets.filter(
                (x) =>
                    x.id !== ticket.id &&
                    !x.merged_into &&
                    (ticket.tenant ? true : !x.tenant),
            ),
        ),
    ]);
    return (
        <>
            <Heading
                icon={<LifeBuoy />}
                title={ticket.subject}
                description={`${ticket.number} · ${ticket.tenant?.name ?? ticket.requester?.email ?? ''}`}
            />
            <AdminTicket
                ticket={ticket}
                settings={settings}
                admins={admins}
                canned={canned}
                siblings={siblings}
            />
        </>
    );
}
