import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Gem } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getLocale, getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminDetailPage } from '../../detail-page';
import { pageParams } from '../../table-params';
import { PlanEditor } from '../plan-editor';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('plans.admin.plans.title') };
}

/** One plan's editor ("new" opens an empty one). */
export default async function PlanPage({
    params,
    searchParams,
}: {
    params: Promise<{ key: string }>;
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const [{ key }, sp] = await Promise.all([params, searchParams]);
    const isNew = key === 'new';
    const { page } = pageParams(sp, []);
    const [t, locale, plans, catalogue, history, extensions, matrix] =
        await Promise.all([
            getT(),
            getLocale(),
            papi<Schemas['PlatformPlan'][]>('/platform/plans').then(
                (r) => r.data,
            ),
            papi<Schemas['PlatformEntitlementCatalogue']>(
                '/platform/entitlements/catalogue',
            ).then((r) => r.data),
            isNew
                ? Promise.resolve(null)
                : papi<Schemas['PlatformAuditLog'][]>(
                      `/platform/audit-logs?plan_key=${encodeURIComponent(key)}&page=${page}&limit=25`,
                  ).then((r) => ({
                      rows: r.data,
                      total: r.total ?? r.data.length,
                  })),
            papi<Schemas['PlatformExtension'][]>('/platform/extensions').then(
                (r) => r.data,
            ),
            isNew
                ? Promise.resolve(null)
                : papi<Schemas['PlatformPlanExtensions']>(
                      `/platform/plans/${encodeURIComponent(key)}/extensions`,
                  )
                      .then((r) => r.data.rules)
                      .catch(() => null),
        ]);
    const plan = isNew ? null : plans.find((p) => p.key === key);
    if (plan === undefined) notFound();
    const title = plan
        ? (locale === 'tr' ? plan.name_tr : plan.name_en) || plan.key
        : t('plans.admin.plans.add');
    return (
        <AdminDetailPage
            icon={<Gem />}
            title={title}
            description={
                plan
                    ? t('admin.plans.editHint', {
                          key: plan.key,
                          count: plan.tenant_count,
                      })
                    : t('plans.admin.plans.description')
            }
            status={
                plan && (
                    <>
                        <Badge variant="outline">
                            {plan.active
                                ? t('plans.admin.plans.active')
                                : t('plans.admin.plans.inactive')}
                        </Badge>
                        <Badge variant="outline">
                            {plan.public
                                ? t('plans.admin.plans.public')
                                : t('plans.admin.plans.hidden')}
                        </Badge>
                    </>
                )
            }
        >
            <PlanEditor
                key={plan?.key ?? 'new'}
                plan={plan}
                catalogue={catalogue}
                history={history}
                extensions={extensions}
                matrix={matrix}
            />
        </AdminDetailPage>
    );
}
