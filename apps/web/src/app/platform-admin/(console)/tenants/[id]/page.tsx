import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Building2, PauseCircle } from 'lucide-react';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { getT } from '@/i18n/server';
import { companySignals, companyTab, type CompanyTab } from '@/lib/company';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AuditList } from '../../audit/audit-list';
import { SubscriptionBadge, TenantStatusBadge } from '../../badges';
import { pageParams } from '../../table-params';
import { CompanyFacts } from './company-facts';
import {
    AccountsSection,
    ActivityCard,
    CompanyTabs,
    FailuresCard,
    PeopleCard,
    PlanCard,
    SignalsCard,
    SupportSections,
    ToolsCard,
    WebhooksCard,
} from './company-ui';
import { InviteOwner, TenantActions, TenantSettings } from './tenant-client';
import { TenantBilling } from './tenant-billing';
import { TenantPlan } from './tenant-plan';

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
                    <AccountsSection insight={insight} />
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
            const plans =
                (await maybe<Schemas['PlatformPlan'][]>('/platform/plans')) ??
                [];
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
                <SupportSections
                    id={id}
                    tickets={tickets?.tickets ?? null}
                    sessions={sessions}
                    requests={requests}
                />
            );
        },
        settings: async () => <TenantSettings tenant={tenant} />,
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
        <>
            <Link
                href="/tenants"
                className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" /> {t('platform.tenant.back')}
            </Link>
            <header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                <div className="flex min-w-0 items-start gap-4">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary/20 to-primary/5 text-primary ring-1 ring-primary/15 [&_svg]:size-5">
                        <Building2 />
                    </span>
                    <div className="grid min-w-0 gap-1.5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <h1 className="text-2xl font-semibold tracking-tight break-words">
                                {tenant.name}
                            </h1>
                            {tenant.status !== 'active' && (
                                <TenantStatusBadge status={tenant.status} />
                            )}
                            <SubscriptionBadge
                                status={tenant.subscription_status}
                            />
                        </div>
                        <CompanyFacts
                            tenant={tenant}
                            plan={plan?.overview ?? null}
                        />
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <TenantActions tenant={tenant} />
                </div>
            </header>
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
            <CompanyTabs id={id} current={tab} marks={marks} />
            <div key={tab} data-testid={`company-${tab}`}>
                {await sections[tab]()}
            </div>
        </>
    );
}
