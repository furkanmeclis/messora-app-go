import type { Metadata } from 'next';
import { Handshake } from 'lucide-react';
import { getT } from '@/i18n/server';
import { PARTNER_APPLICATION_STATUSES } from '@/lib/partners';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../../list-page';
import { apiQuery } from '../../table-params';
import { ProvidersAdmin } from './applications-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.admin.applications') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Provider programme applications: the queue, the detail and decisions. */
export default async function ProviderApplicationsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const raw = sp.status;
    // The queue opens on the applications waiting for a decision.
    const status = (PARTNER_APPLICATION_STATUSES as readonly string[]).includes(
        raw ?? '',
    )
        ? raw
        : raw === 'all'
          ? undefined
          : 'pending';
    const id = sp.id && UUID.test(sp.id) ? sp.id : undefined;
    const [t, list, plans, selected] = await Promise.all([
        getT(),
        papi<Schemas['PartnerApplicationList']>(
            `/platform/partner-applications?${apiQuery(sp, ['q'], { status })}`,
        ).then((r) => r.data),
        papi<Schemas['PlatformPlan'][]>('/platform/plans')
            .then((r) => r.data)
            .catch(() => [] as Schemas['PlatformPlan'][]),
        id
            ? papi<Schemas['PartnerApplication']>(
                  `/platform/partner-applications/${encodeURIComponent(id)}`,
              )
                  .then((r) => r.data)
                  .catch(() => null)
            : Promise.resolve(null),
    ]);
    return (
        <AdminListPage
            icon={<Handshake />}
            title={t('provider.admin.applications')}
            description={t('partners.admin.description')}
            filters={{
                search: { placeholder: t('partners.admin.search') },
                chips: {
                    allLabel: t('partners.admin.all'),
                    allValue: 'all',
                    fallback: 'pending',
                    chips: [
                        {
                            value: 'pending',
                            label: t('partners.statuses.pending'),
                            tone: 'warn',
                            count: list.counts.pending,
                        },
                        {
                            value: 'approved',
                            label: t('partners.statuses.approved'),
                            tone: 'good',
                            count: list.counts.approved,
                        },
                        {
                            value: 'rejected',
                            label: t('partners.statuses.rejected'),
                            tone: 'muted',
                            count: list.counts.rejected,
                        },
                    ],
                },
            }}
        >
            <ProvidersAdmin
                applications={list.applications}
                plans={plans}
                selected={selected}
            />
        </AdminListPage>
    );
}
