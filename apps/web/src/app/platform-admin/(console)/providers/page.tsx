import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Handshake } from 'lucide-react';
import { getT } from '@/i18n/server';
import { applicationsPath } from '@/lib/partners';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { ActiveProviders } from './providers-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('partners.admin.title') };
}

/**
 * The providers themselves, the active ones first, with their last 30 days;
 * applications waiting for a decision are announced above the list.
 */
export default async function ProvidersPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    // The applications lived here: their links (?id=, ?status=) go on.
    const moved = applicationsPath(await searchParams);
    if (moved) redirect(moved);
    const [t, report, pending, plans] = await Promise.all([
        getT(),
        papi<Schemas['PlatformPartnerReport']>(
            '/platform/partners/report',
        ).then((r) => r.data),
        papi<Schemas['PartnerApplicationList']>(
            '/platform/partner-applications?status=pending',
        ).then((r) => r.data.counts.pending),
        papi<Schemas['PlatformPlan'][]>('/platform/plans')
            .then((r) => r.data)
            .catch(() => [] as Schemas['PlatformPlan'][]),
    ]);
    return (
        <AdminListPage
            icon={<Handshake />}
            title={t('partners.admin.title')}
            description={t('provider.admin.active.description')}
        >
            <ActiveProviders report={report} pending={pending} plans={plans} />
        </AdminListPage>
    );
}
