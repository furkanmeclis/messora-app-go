import type { Metadata } from 'next';
import Link from 'next/link';
import { LifeBuoy, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SupportLive } from '@/components/support/live';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { adminStatus } from '@/lib/support';
import { AdminListPage } from '../list-page';
import { InboxClient, TicketSelects } from './inbox-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.admin.inbox.title') };
}

const STATUSES = ['open', 'pending', 'resolved', 'closed'];
const PRIORITIES = ['low', 'normal', 'high'];
const UUID = /^[0-9a-f-]{36}$/i;

type Search = {
    status?: string;
    category?: string;
    priority?: string;
    tenant_id?: string;
    source?: string;
    assignee?: string;
    q?: string;
};

/** The support inbox: every company's tickets with their SLA timers. */
export default async function TicketsPage({
    searchParams,
}: {
    searchParams: Promise<Search>;
}) {
    const sp = await searchParams;
    const q = new URLSearchParams();
    // Open tickets by default; "all" shows every status.
    const status = sp.status ?? 'open';
    if (STATUSES.includes(status)) q.set('status', status);
    if (sp.priority && PRIORITIES.includes(sp.priority))
        q.set('priority', sp.priority);
    if (sp.category && /^[a-z][a-z0-9_]{0,39}$/.test(sp.category))
        q.set('category', sp.category);
    if (sp.tenant_id && UUID.test(sp.tenant_id))
        q.set('tenant_id', sp.tenant_id);
    if (sp.source && ['panel', 'feedback', 'email'].includes(sp.source))
        q.set('source', sp.source);
    if (
        sp.assignee &&
        (sp.assignee === 'me' ||
            sp.assignee === 'none' ||
            UUID.test(sp.assignee))
    ) {
        q.set('assignee', sp.assignee);
    }
    if (sp.q?.trim()) q.set('q', sp.q.trim().slice(0, 100));
    const [t, list, settings, admins] = await Promise.all([
        getT(),
        papi<Schemas['PlatformSupportTicketList']>(
            `/platform/support/tickets?${q}`,
        ).then((r) => r.data),
        papi<Schemas['SupportSettings']>('/platform/support/settings').then(
            (r) => r.data,
        ),
        papi<Schemas['SupportPerson'][]>('/platform/support/admins').then(
            (r) => r.data,
        ),
    ]);
    return (
        <AdminListPage
            icon={<LifeBuoy />}
            title={t('support.admin.inbox.title')}
            description={t('support.admin.inbox.description')}
            actions={
                <Button asChild variant="outline">
                    <Link href="/settings/support">
                        <Settings />
                        {t('support.admin.nav.settings')}
                    </Link>
                </Button>
            }
            filters={{
                search: { placeholder: t('support.admin.inbox.search') },
                chips: {
                    allLabel: t('support.admin.inbox.all'),
                    // Open tickets by default; "all" shows every status.
                    allValue: 'all',
                    fallback: 'open',
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: adminStatus(t, s),
                        count: list.counts[s as keyof typeof list.counts],
                        tone:
                            s === 'open'
                                ? 'warn'
                                : s === 'pending'
                                  ? 'default'
                                  : 'muted',
                    })),
                },
                selects: (
                    <TicketSelects
                        categories={settings.categories}
                        admins={admins}
                    />
                ),
                selectParams: [
                    'category',
                    'source',
                    'priority',
                    'assignee',
                    'tenant_id',
                ],
            }}
        >
            <SupportLive />
            <InboxClient list={list} categories={settings.categories} />
        </AdminListPage>
    );
}
