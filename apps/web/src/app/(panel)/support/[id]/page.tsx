import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LifeBuoy } from 'lucide-react';
import { SupportLive } from '@/components/support/live';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { TicketView } from './ticket-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A ticket and its conversation with the support team. */
export default async function TicketPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    if (!UUID.test(id)) notFound();
    await requireMe();
    const t = await getT();
    let ticket: Schemas['SupportTicketDetail'];
    try {
        ticket = (
            await api<Schemas['SupportTicketDetail']>(`/support/tickets/${id}`)
        ).data;
    } catch (e) {
        if (e instanceof ApiError && e.status === 404) notFound();
        throw e;
    }
    const options = (await api<Schemas['SupportOptions']>('/support/options'))
        .data;
    return (
        <>
            <PageHeading
                icon={<LifeBuoy />}
                title={ticket.subject}
                description={`${ticket.number} · ${t(`support.statusHint.${ticket.status}`)}`}
            />
            <SupportLive ticketId={ticket.id} />
            <TicketView ticket={ticket} options={options} />
        </>
    );
}
