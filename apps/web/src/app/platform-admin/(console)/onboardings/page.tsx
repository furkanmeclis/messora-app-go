import type { Metadata } from 'next';
import Link from 'next/link';
import { Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../admin-table';
import { AdminListPage } from '../list-page';
import { apiQuery, pageParams } from '../table-params';
import { OnboardingList, StatCards } from './onboardings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.onboardings.title') };
}

/** Tech Provider onboarding tracking. */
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
        <AdminListPage
            icon={<Workflow />}
            title={t('admin.onboardings.title')}
            description={t('admin.onboardings.description')}
            intro={stats.enabled ? <StatCards stats={stats} /> : undefined}
            filters={
                stats.enabled
                    ? {
                          search: {
                              placeholder: t('admin.onboardings.search'),
                          },
                          chips: {
                              allLabel: t('admin.table.all'),
                              chips: [
                                  {
                                      value: 'failed',
                                      label: t(
                                          'admin.onboardings.status.failed',
                                      ),
                                      tone: 'bad',
                                      count: stats.failed,
                                  },
                                  {
                                      value: 'running',
                                      label: t(
                                          'admin.onboardings.status.running',
                                      ),
                                      tone: 'default',
                                      count: stats.running,
                                  },
                                  {
                                      value: 'completed',
                                      label: t(
                                          'admin.onboardings.status.completed',
                                      ),
                                      tone: 'good',
                                      count: stats.completed,
                                  },
                                  {
                                      value: 'cancelled',
                                      label: t(
                                          'admin.onboardings.status.cancelled',
                                      ),
                                      tone: 'muted',
                                      count: stats.cancelled,
                                  },
                              ],
                          },
                          dateRange: true,
                          selectParams: ['tenant_id'],
                      }
                    : undefined
            }
        >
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
                />
            )}
        </AdminListPage>
    );
}
