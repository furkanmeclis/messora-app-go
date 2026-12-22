import type { Metadata } from 'next';
import { Bug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { FilterSelect } from '../admin-table';
import { AdminListPage } from '../list-page';
import { ErrorList } from './errors-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.errors.title') };
}

const STATUSES = ['open', 'resolved', 'ignored'] as const;
const SOURCES = ['server', 'worker', 'web'] as const;

/** Grouped server and panel errors. */
export default async function ErrorsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const status = STATUSES.find((s) => s === sp.status) ?? '';
    const source = SOURCES.find((s) => s === sp.source) ?? '';
    const q = (sp.q ?? '').trim().slice(0, 200);
    const p = new URLSearchParams({ limit: '200' });
    if (status) p.set('status', status);
    if (source) p.set('source', source);
    if (q) p.set('q', q);
    const [t, , rows] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['ErrorGroup'][]>(`/platform/errors?${p}`).then(
            (r) => r.data,
        ),
    ]);
    return (
        <AdminListPage
            icon={<Bug />}
            title={t('ops.errors.title')}
            description={t('ops.errors.description')}
            filters={{
                search: { placeholder: t('ops.errors.search') },
                chips: {
                    allLabel: t('ops.errors.allStatuses'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`ops.errors.status.${s}`),
                        tone:
                            s === 'open'
                                ? 'bad'
                                : s === 'resolved'
                                  ? 'good'
                                  : 'muted',
                    })),
                },
                selects: (
                    <FilterSelect
                        param="source"
                        label={t('ops.errors.allSources')}
                        options={SOURCES.map((s) => ({
                            value: s,
                            label: t(`ops.errors.source.${s}`),
                        }))}
                    />
                ),
                selectParams: ['source'],
            }}
        >
            <ErrorList rows={rows} />
        </AdminListPage>
    );
}
