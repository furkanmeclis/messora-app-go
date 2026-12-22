import type { Metadata } from 'next';
import { Download, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { acquisitionRange } from '@/lib/admin-days';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { AcquisitionClient } from './acquisition-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('acquisition.title') };
}

/** Sign-ups by marketing source: first touch, funnel, CSV. */
export default async function AcquisitionPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string; to?: string }>;
}) {
    const sp = await searchParams;
    // A start the API would refuse is dropped, with a message.
    const range0 = acquisitionRange(
        sp.from,
        sp.to,
        new Date().toISOString().slice(0, 10),
    );
    const q = new URLSearchParams();
    if (range0.from) q.set('from', range0.from);
    if (range0.to) q.set('to', range0.to);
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
            {range0.invalid && (
                <p
                    role="alert"
                    className="mb-4 text-sm text-destructive"
                    data-testid="acquisition-invalid-range"
                >
                    {t('acquisition.invalidRange')}
                </p>
            )}
            <AcquisitionClient data={data} plans={plans} />
        </AdminListPage>
    );
}
