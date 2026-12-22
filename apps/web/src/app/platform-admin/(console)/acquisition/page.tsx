import type { Metadata } from 'next';
import { Download, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { AcquisitionClient } from './acquisition-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('acquisition.title') };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Sign-ups by marketing source: first touch, funnel, CSV. */
export default async function AcquisitionPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string; to?: string }>;
}) {
    const sp = await searchParams;
    const q = new URLSearchParams();
    if (sp.from && DATE.test(sp.from)) q.set('from', sp.from);
    if (sp.to && DATE.test(sp.to)) q.set('to', sp.to);
    const qs = q.toString() ? `?${q}` : '';
    const [t, plans, data] = await Promise.all([
        getT(),
        papi<Schemas['PlatformPlan'][]>('/platform/plans')
            .then((r) => r.data)
            .catch(() => [] as Schemas['PlatformPlan'][]),
        papi<Schemas['PlatformAcquisition']>(`/platform/acquisition${qs}`).then(
            (r) => r.data,
        ),
    ]);
    const range = `from=${data.from}&to=${data.to}`;
    return (
        <AdminListPage
            icon={<Megaphone />}
            title={t('acquisition.title')}
            description={t('acquisition.description')}
            actions={
                <Button asChild variant="outline">
                    <a
                        href={`/bff/acquisition/export?${range}`}
                        download
                        data-testid="acquisition-export"
                    >
                        <Download aria-hidden />
                        {t('acquisition.export')}
                    </a>
                </Button>
            }
            filters={{
                dateRange: {
                    label: `${data.from} – ${data.to}`,
                },
            }}
        >
            <AcquisitionClient data={data} plans={plans} />
        </AdminListPage>
    );
}
