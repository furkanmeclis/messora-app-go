import type { Metadata } from 'next';
import { Webhook } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { CallbacksTable } from './callbacks-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.admin.callbacks.title') };
}

/** Every PayTR callback with its hash check and outcome. */
export default async function CallbacksPage() {
    const [t, rows] = await Promise.all([
        getT(),
        papi<Schemas['PaytrCallback'][]>(
            '/platform/billing/paytr/callbacks',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Webhook />}
                title={t('cards.admin.callbacks.title')}
                description={t('cards.admin.callbacks.description')}
            />
            <CallbacksTable rows={rows} />
        </>
    );
}
