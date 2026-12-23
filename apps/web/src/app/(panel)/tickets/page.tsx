import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { TicketsClient } from './tickets-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('tickets.title') };
}

const STATUSES = [
    'open',
    'waiting_customer',
    'waiting_internal',
    'resolved',
    'closed',
];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const UUID = /^[0-9a-f-]{36}$/;

/** Tickets: the list with filters. */
export default async function TicketsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    await requirePermission('tickets.read');
    const t = await getT();
    const sp = await searchParams;
    const q = new URLSearchParams({ limit: '50' });
    const filters = {
        status: STATUSES.includes(sp.status ?? '') ? (sp.status ?? '') : '',
        priority: PRIORITIES.includes(sp.priority ?? '')
            ? (sp.priority ?? '')
            : '',
        department:
            sp.department && UUID.test(sp.department) ? sp.department : '',
        mine: sp.mine === '1',
    };
    if (filters.status) q.set('status', filters.status);
    if (filters.priority) q.set('priority', filters.priority);
    if (filters.department) q.set('department_id', filters.department);
    if (filters.mine) q.set('assignee', 'me');
    let tickets: Schemas['Ticket'][];
    try {
        tickets = (await api<Schemas['Ticket'][]>(`/tickets?${q}`)).data;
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
                tickets={tickets}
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
