import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { ErrorDetail } from './error-detail';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.errors.title') };
}

/** One error group with its latest (scrubbed) sample. */
export default async function ErrorGroupPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const [t] = await Promise.all([getT(), requirePlatformMe()]);
    let group: Schemas['ErrorGroupDetail'];
    try {
        group = (
            await papi<Schemas['ErrorGroupDetail']>(
                `/platform/errors/${encodeURIComponent(id)}`,
            )
        ).data;
    } catch (err) {
        if (
            err instanceof ApiError &&
            (err.status === 404 || err.status === 422)
        )
            notFound();
        throw err;
    }
    return (
        <ErrorDetail
            group={group}
            title={t(`ops.errors.source.${group.source}`)}
            description={group.route || undefined}
            back={{ href: '/errors', label: t('ops.errors.detail.back') }}
        />
    );
}
