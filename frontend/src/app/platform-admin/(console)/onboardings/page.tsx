import type { Metadata } from 'next';
import Link from 'next/link';
import { Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../admin-table';
import { Heading } from '../heading';
import { apiQuery, pageParams } from '../table-params';
import { OnboardingList } from './onboardings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.onboardings.title') };
}

/** Tech Provider onboarding tracking (Phase 18 P2). */
export default async function OnboardingsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const { page, limit } = pageParams(sp, []);
    const q = apiQuery(sp, ['q', 'status', 'tenant_id', 'from', 'to'], {
        page,
        limit,
    });
    const [t, stats, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformOnboardingStats']>(
            '/platform/tech-provider/onboarding-stats',
        ).then((r) => r.data),
        papi<Schemas['PlatformOnboarding'][]>(
            `/platform/tech-provider/onboardings?${q}`,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<Workflow />}
                title={t('admin.onboardings.title')}
                description={t('admin.onboardings.description')}
            />
            {!stats.enabled ? (
                <div className="rounded-2xl border bg-card">
                    <EmptyState
                        icon={<Workflow />}
                        title={t('admin.onboardings.disabled')}
                        hint={t('admin.onboardings.disabledHint')}
                        action={
                            <Button asChild variant="outline" size="sm">
                                <Link href="/settings/tech-provider">
                                    {t('platform.nav.techProvider')}
                                </Link>
                            </Button>
                        }
                    />
                </div>
            ) : (
                <OnboardingList
                    rows={list.data}
                    total={list.total ?? list.data.length}
                    page={page}
                    pageSize={limit}
                    stats={stats}
                />
            )}
        </>
    );
}
