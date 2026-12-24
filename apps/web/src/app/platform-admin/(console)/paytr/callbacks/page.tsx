import type { Metadata } from 'next';
import { Webhook } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../../list-page';
import { apiQuery } from '../../table-params';
import { CallbacksTable } from './callbacks-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.admin.callbacks.title') };
}

const OUTCOMES = [
    'processed',
    'duplicate',
    'rejected',
    'failed',
    'unknown_order',
] as const;

/** Every PayTR callback with its hash check and outcome. */
export default async function CallbacksPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const outcome = OUTCOMES.find((o) => o === sp.outcome);
    // The API matches the order number exactly and takes at most 64
    // characters: a longer value is cut so it can never fail the page.
    const oid = (sp.merchant_oid ?? '').trim().slice(0, 64);
    const q = apiQuery(sp, [], { outcome, merchant_oid: oid });
    const [t, rows] = await Promise.all([
        getT(),
        papi<Schemas['PaytrCallback'][]>(
            `/platform/billing/paytr/callbacks?${q}`,
        ).then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<Webhook />}
            title={t('cards.admin.callbacks.title')}
            description={t('cards.admin.callbacks.description')}
            filters={{
                search: {
                    placeholder: t('cards.admin.callbacks.exactOrder'),
                    param: 'merchant_oid',
                },
                chips: {
                    param: 'outcome',
                    allLabel: t('cards.admin.callbacks.all'),
                    chips: OUTCOMES.map((o) => ({
                        value: o,
                        label: t(`cards.admin.callbacks.outcomes.${o}`),
                        tone:
                            o === 'processed'
                                ? 'good'
                                : o === 'duplicate'
                                  ? 'muted'
                                  : o === 'rejected'
                                    ? 'bad'
                                    : 'warn',
                    })),
                },
            }}
        >
            <CallbacksTable
                key={q.toString()}
                rows={rows}
                filtered={!!outcome || oid !== ''}
            />
        </AdminListPage>
    );
}
