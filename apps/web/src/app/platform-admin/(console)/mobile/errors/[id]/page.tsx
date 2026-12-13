import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Bug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../../heading';
import { IssueDetail } from './issue-detail';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mobileApp.errors.title') };
}

/** One mobile issue with its latest reports and version distribution. */
export default async function MobileIssuePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const [t] = await Promise.all([getT(), requirePlatformMe()]);
    let issue: Schemas['MobileErrorIssueDetail'];
    try {
        issue = (
            await papi<Schemas['MobileErrorIssueDetail']>(
                `/platform/mobile-app/errors/${encodeURIComponent(id)}`,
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
                href="/mobile/errors"
                className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" />
                {t('mobileApp.errors.back')}
            </Link>
            <Heading
                icon={<Bug />}
                title={issue.name}
                description={issue.culprit || undefined}
            />
            <IssueDetail issue={issue} />
        </>
    );
}
