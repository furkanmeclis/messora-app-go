import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Building2, PauseCircle } from 'lucide-react';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { getT } from '@/i18n/server';
import {
    COMPANY_TABS,
    companySignals,
    companyTab,
    type CompanyTab,
} from '@/lib/company';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AuditList } from '../../audit/audit-list';
import { SubscriptionBadge, TenantStatusBadge } from '../../badges';
import { AdminDetailPage } from '../../detail-page';
import { pageParams } from '../../table-params';
import { CompanyFacts } from './company-facts';
import {
    AccountsSection,
    ActivityCard,
    FailuresCard,
    PeopleCard,
    PlanCard,
    SignalsCard,
    ToolsCard,
    WebhooksCard,
} from './company-ui';
import { InviteOwner, TenantActions } from './tenant-client';
import { TenantBilling } from './tenant-billing';
import { TenantExtensions } from './tenant-extensions';
import { TenantPlan } from './tenant-plan';
import { TenantSettings } from './tenant-settings';
import { TenantSupport } from './tenant-support';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.tenants.title') };
}

/** data of path, or null when it could not be read: the rest still shows. */
const maybe = <T,>(path: string) =>
    papi<T>(path)
        .then((r) => r.data)
        .catch(() => null);

const RANK = { critical: 0, warning: 1, info: 2 } as const;

/** One company: its state, what stands out, and everything to help it. */
export default async function TenantPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const [{ id }, sp, t] = await Promise.all([params, searchParams, getT()]);
    const tab = companyTab(sp.tab);
    const base = `/platform/tenants/${id}`;
    const tenant = await papi<Schemas['PlatformTenantDetail']>(base)
        .then((r) => r.data)
        .catch((err) => {
            if (
                err instanceof ApiError &&
                (err.status === 404 || err.status === 422)
            ) {
                return null;
            }
            throw err;
        });
    if (!tenant) notFound();
    // The header and the marks on the tabs need these in every section.
    const [insight, plan, billing, tickets] = await Promise.all([
        maybe<Schemas['PlatformTenantInsight']>(`${base}/insight`),
        maybe<Schemas['PlatformTenantPlan']>(`${base}/plan`),
        maybe<Schemas['PlatformTenantBilling']>(`${base}/billing`),
        maybe<Schemas['PlatformSupportTicketList']>(
            `/platform/support/tickets?tenant_id=${id}`,
        ),
    ]);
    const signals = companySignals({
        tenant,
        insight,
        plan: plan?.overview ?? null,
        proformas: billing?.proformas ?? [],
        openTickets:
            tickets?.tickets.filter((x) => x.status === 'open').length ?? 0,
    });
    const marks: Partial<Record<CompanyTab, keyof typeof RANK>> = {};
    for (const s of signals) {
        const m = marks[s.tab];
        if (!m || RANK[s.level] < RANK[m]) marks[s.tab] = s.level;
    }
    const unavailable = (
        <Card>
            <CardContent className="text-sm text-muted-foreground">
                {t('company.unavailable')}
            </CardContent>
        </Card>
    );

    const sections: Record<CompanyTab, () => Promise<React.ReactNode>> = {
        overview: async () => (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 gap-6">
                    <SignalsCard id={id} signals={signals} />
                    {insight ? <ActivityCard insight={insight} /> : unavailable}
                    {insight && <WebhooksCard insight={insight} />}
                </div>
                <div className="grid min-w-0 gap-6">
                    {plan ? (
                        <PlanCard
                            id={id}
                            plan={plan.overview}
                            billing={billing}
                        />
                    ) : (
                        unavailable
                    )}
                    {insight && <ToolsCard insight={insight} />}
                </div>
            </div>
        ),
        whatsapp: async () =>
            insight ? (
                <div className="grid gap-6">
                    <AccountsSection insight={insight} tenantId={id} />
                    <FailuresCard insight={insight} />
                </div>
            ) : (
                unavailable
            ),
        people: async () =>
            insight ? (
                <PeopleCard
                    people={insight.people}
                    action={<InviteOwner tenant={tenant} />}
                />
            ) : (
                unavailable
            ),
        billing: async () => {
            const [plansList, rights, extensions] = await Promise.all([
                maybe<Schemas['PlatformPlan'][]>('/platform/plans'),
                maybe<Schemas['PlatformExtensionRight'][]>(
                    `${base}/extension-rights`,
                ),
                maybe<Schemas['PlatformExtension'][]>('/platform/extensions'),
            ]);
            const plans = plansList ?? [];
            return (
                <>
                    {plan ? (
                        <TenantPlan tenantId={id} data={plan} plans={plans} />
                    ) : (
                        unavailable
                    )}
                    {billing && (
                        <TenantBilling
                            tenantId={id}
                            data={billing}
                            plans={plans}
                        />
                    )}
                    {rights && extensions && (
                        <TenantExtensions
                            tenantId={id}
                            rights={rights}
                            extensions={extensions.map((e) => ({
                                key: e.key,
                                name: e.name,
                            }))}
                        />
                    )}
                </>
            );
        },
        support: async () => {
            const [sessions, requests] = await Promise.all([
                maybe<Schemas['SupportGrant'][]>(
                    `/platform/support-sessions?tenant_id=${id}`,
                ),
                maybe<Schemas['DataRequest'][]>(
                    `/platform/data-requests?tenant_id=${id}`,
                ),
            ]);
            return (
                <TenantSupport
                    tenant={tenant}
                    tickets={tickets?.tickets ?? null}
                    sessions={sessions}
                    requests={requests}
                />
            );
        },
        settings: async () => (
            <TenantSettings
                tenant={tenant}
                reviews={await maybe<Schemas['PlatformTenantAnswerReviews']>(
                    `/platform/tenants/${id}/answer-reviews`,
                )}
            />
        ),
        audit: async () => {
            const { page, limit } = pageParams(sp, []);
            const list = await papi<Schemas['PlatformAuditLog'][]>(
                `/platform/audit-logs?tenant_id=${id}&page=${page}&limit=${limit}`,
            ).catch(() => null);
            return list ? (
                <div className="grid gap-4">
                    <p className="text-sm text-muted-foreground">
                        {t('company.audit.hint')}
                    </p>
                    <AuditList
                        compact
                        rows={list.data}
                        total={list.total ?? list.data.length}
                        page={page}
                        pageSize={limit}
                    />
                </div>
            ) : (
                unavailable
            );
        },
    };

    return (
        <AdminDetailPage
            back={{ href: '/tenants', label: t('platform.tenant.back') }}
            icon={<Building2 />}
            title={tenant.name}
            status={
                <>
                    {tenant.status !== 'active' && (
                        <TenantStatusBadge status={tenant.status} />
                    )}
                    <SubscriptionBadge status={tenant.subscription_status} />
                </>
            }
            description={
                <CompanyFacts tenant={tenant} plan={plan?.overview ?? null} />
            }
            actions={<TenantActions tenant={tenant} />}
            tabsLabel={t('company.tabs.label')}
            tabs={COMPANY_TABS.map((x) => ({
                href: `/tenants/${id}${x === 'overview' ? '' : `?tab=${x}`}`,
                label: t(`company.tabs.${x}`),
                active: x === tab,
                mark: marks[x] && marks[x] !== 'info' ? marks[x] : undefined,
                scroll: false,
                testId: `company-tab-${x}`,
            }))}
        >
            {tenant.status === 'suspended' && (
                <Alert variant="destructive" className="mb-5">
                    <PauseCircle />
                    <AlertTitle data-testid="suspended-reason">
                        {t('platform.tenant.suspended', {
                            reason: tenant.suspended_reason ?? '—',
                        })}
                    </AlertTitle>
                </Alert>
            )}
            <div key={tab} data-testid={`company-${tab}`}>
                {await sections[tab]()}
            </div>
        </AdminDetailPage>
    );
}
