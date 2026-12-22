import type { Metadata } from 'next';
import { FileText } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { ProformasTable } from './proformas-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('billing.admin.proformas.title') };
}

const STATUSES = ['open', 'partially_paid', 'paid', 'void'] as const;

/** Proformas of every company. */
export default async function ProformasPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const status = STATUSES.find((s) => s === sp.status);
    const q = apiQuery(sp, ['q', 'tenant_id', 'from', 'to'], { status });
    const [t, rows] = await Promise.all([
        getT(),
        papi<Schemas['Proforma'][]>(`/platform/billing/proformas?${q}`).then(
            (r) => r.data,
        ),
    ]);
    return (
        <AdminListPage
            icon={<FileText />}
            title={t('billing.admin.proformas.title')}
            description={t('billing.admin.proformas.description')}
            filters={{
                search: { placeholder: t('admin.proformas.search') },
                chips: {
                    allLabel: t('billing.admin.proformas.all'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`billing.proforma.state.${s}`),
                        tone:
                            s === 'paid'
                                ? 'good'
                                : s === 'void'
                                  ? 'muted'
                                  : 'warn',
                    })),
                },
                dateRange: true,
                selectParams: ['tenant_id'],
            }}
        >
            <ProformasTable key={q.toString()} rows={rows} />
        </AdminListPage>
    );
}
