import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { parseTicketFilters, ticketQuery } from '@/lib/ticket-filters';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { TicketsClient } from './tickets-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('tickets.title') };
}

/** Tickets: the list with filters. */
export default async function TicketsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    await requirePermission('tickets.read');
    const t = await getT();
    const sp = await searchParams;
    const filters = parseTicketFilters(sp);
    let tickets: Schemas['Ticket'][];
    let next: string | undefined;
    try {
        const r = await api<Schemas['Ticket'][]>(
            `/tickets?${ticketQuery(filters)}`,
        );
        tickets = r.data;
        next = r.nextCursor;
    } catch (err) {
        if (err instanceof ApiError && err.code === 'EXTENSION_NOT_ACTIVE') {
            return (
                <>
                    <PageHeading title={t('tickets.title')} />
                    <Alert>
                        <AlertDescription>
                            {t('tickets.notInstalled')}{' '}
                            <Link className="underline" href="/market">
                                {t('departments.openMarket')}
                            </Link>
                        </AlertDescription>
                    </Alert>
                </>
            );
        }
        throw err;
    }
    const departments = await api<Schemas['Department'][]>('/departments')
        .then((r) => r.data)
        .catch(() => [] as Schemas['Department'][]);
    return (
        <>
            <PageHeading
                title={t('tickets.title')}
                description={t('tickets.description')}
            />
            <TicketsClient
                key={JSON.stringify(filters)}
                initial={tickets}
                initialCursor={next}
                departments={departments.map((d) => ({
                    id: d.id,
                    code: d.code,
                    name: d.name,
                }))}
                filters={filters}
            />
        </>
    );
}
