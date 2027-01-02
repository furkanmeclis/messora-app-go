import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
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
        <IssueDetail
            issue={issue}
            title={
                issue.reason
                    ? t(`mobileApp.errors.reasons.${issue.reason}`)
                    : issue.name
            }
            description={issue.culprit || undefined}
            back={{ href: '/mobile/errors', label: t('mobileApp.errors.back') }}
        />
    );
}
