import type { Metadata } from 'next';
import { LifeBuoy } from 'lucide-react';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { NewTicketForm } from './new-ticket-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.newTitle') };
}

/** Opens a support ticket. */
export default async function NewTicketPage() {
    const me = await requireMe();
    const [t, options] = await Promise.all([
        getT(),
        api<Schemas['SupportOptions']>('/support/options').then((r) => r.data),
    ]);
    return (
        <>
            <PageHeading
                icon={<LifeBuoy />}
                title={t('support.newTitle')}
                description={t('support.newDescription')}
            />
            <NewTicketForm
                options={options}
                workspace={me.tenant?.name ?? ''}
                user={`${me.user.name} <${me.user.email}>`}
            />
        </>
    );
}
