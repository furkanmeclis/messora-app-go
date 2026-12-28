import type { Metadata } from 'next';
import Link from 'next/link';
import { LifeBuoy, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SupportLive } from '@/components/support/live';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { TicketTable } from './support-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.title') };
}

/** The workspace's support tickets. */
export default async function SupportPage() {
    const me = await requireMe();
    const [t, tickets, options] = await Promise.all([
        getT(),
        api<Schemas['SupportTicket'][]>('/support/tickets').then((r) => r.data),
        api<Schemas['SupportOptions']>('/support/options').then((r) => r.data),
    ]);
    return (
        <>
            <PageHeading
                icon={<LifeBuoy />}
                title={t('support.title')}
                description={t('support.description')}
                actions={
                    <Button asChild>
                        <Link href="/support/new" data-testid="support-new">
                            <Plus />
                            {t('support.new')}
                        </Link>
                    </Button>
                }
            />
            <SupportLive />
            <TicketTable
                userId={me.user.id}
                tickets={tickets}
                categories={options.categories}
            />
        </>
    );
}
