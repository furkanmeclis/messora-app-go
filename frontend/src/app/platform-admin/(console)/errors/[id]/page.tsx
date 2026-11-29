import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Bug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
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
        <>
            <Link
                href="/errors"
                className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" />
                {t('ops.errors.detail.back')}
            </Link>
            <Heading
                icon={<Bug />}
                title={t(`ops.errors.source.${group.source}`)}
                description={group.route || undefined}
            />
            <ErrorDetail group={group} />
        </>
    );
}
