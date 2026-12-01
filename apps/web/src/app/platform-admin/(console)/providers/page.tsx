import type { Metadata } from 'next';
import { Handshake } from 'lucide-react';
import { getT } from '@/i18n/server';
import { PARTNER_APPLICATION_STATUSES } from '@/lib/partners';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { apiQuery } from '../table-params';
import { ProvidersAdmin } from './providers-client';
import { ProvidersTabs } from './providers-tabs';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('partners.admin.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Provider programme applications: the queue, the detail and decisions. */
export default async function ProvidersPage({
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
        <>
            <Heading
                icon={<Handshake />}
                title={t('partners.admin.title')}
                description={t('partners.admin.description')}
            />
            <ProvidersTabs />
            <ProvidersAdmin
                applications={list.applications}
                counts={list.counts}
                plans={plans}
                selected={selected}
            />
        </>
    );
}
