import type { Metadata } from 'next';
import { Bug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { ErrorList } from './errors-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.errors.title') };
}

const STATUSES = ['open', 'resolved', 'ignored'];
const SOURCES = ['server', 'worker', 'web'];

/** Grouped server and panel errors. */
export default async function ErrorsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const status = STATUSES.includes(sp.status ?? '') ? sp.status! : '';
    const source = SOURCES.includes(sp.source ?? '') ? sp.source! : '';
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
        <>
            <Heading
                icon={<Bug />}
                title={t('ops.errors.title')}
                description={t('ops.errors.description')}
            />
            <ErrorList rows={rows} status={status} source={source} query={q} />
        </>
    );
}
