import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { workspaceToday } from '@/lib/server/partner';
import { monthStart, usageQuery } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { CreateCustomerDialog, CustomersTable } from './customers-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.customers.title') };
}

/** My customers: every sub-customer with its balance and this month's sends. */
export default async function PartnerCustomersPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('partner.read');
    const sp = await searchParams;
    const today = await workspaceToday();
    const q = (sp.q ?? '').trim().slice(0, 100);
    const status =
        sp.status === 'active' || sp.status === 'suspended' ? sp.status : '';
    const query = usageQuery(
        { from: monthStart(today), to: today, groupBy: 'month' },
        { q, status, limit: 50 },
    );
    const [t, first, settings, warnings] = await Promise.all([
        getT(),
        api<Schemas['PartnerUsage']>(`/partner/usage?${query}`),
        api<Schemas['PartnerSettings']>('/partner/settings').then(
            (r) => r.data,
        ),
        // The list works without them.
        api<Schemas['PartnerWarnings']>('/partner/warnings')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    return (
        <>
            <PageHeading
                title={t('provider.customers.title')}
                description={t('provider.customers.description')}
                actions={
                    can(me, 'partner.manage') ? (
                        <CreateCustomerDialog />
                    ) : undefined
                }
            />
            {warnings &&
                (warnings.low_credit_customers > 0 ||
                    warnings.failed_over_threshold) && (
                    <Alert className="mb-4" data-testid="partner-warnings">
                        <AlertTriangle className="text-warning!" />
                        <AlertDescription className="grid gap-1">
                            {warnings.low_credit_customers > 0 && (
                                <p data-testid="partner-warning-credit">
                                    {t('provider.warnings.credit', {
                                        count: warnings.low_credit_customers,
                                    })}
                                </p>
                            )}
                            {warnings.failed_over_threshold && (
                                <p data-testid="partner-warning-failed">
                                    {t('provider.warnings.failed', {
                                        count: warnings.failed_messages,
                                    })}{' '}
                                    <Link
                                        href="/partner/usage"
                                        className="font-medium text-primary underline-offset-4 hover:underline"
                                    >
                                        {t('provider.warnings.usage')}
                                    </Link>
                                </p>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
            <CustomersTable
                key={query}
                query={query}
                initial={first.data.customers}
                initialCursor={first.nextCursor}
                total={first.data.customers_total}
                q={q}
                status={status}
                threshold={settings.credit_low_threshold ?? null}
            />
        </>
    );
}
