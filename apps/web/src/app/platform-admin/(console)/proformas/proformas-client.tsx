'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Copy, FileDown, FileText } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { ProformaStatusBadge, useMoney } from '@/components/billing';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { voidProformaAction } from '../../billing-actions';
import { ConfirmReason } from '../confirm-reason';
import {
    ClearFilters,
    CsvButton,
    DateRange,
    EmptyState,
    SearchBox,
    StatusChips,
    type AdminClientColumn,
} from '../admin-table';

type Proforma = Schemas['Proforma'];

/** Proformas with their company, PDF and void (admin). */
export function ProformasTable({
    rows,
    showTenant = true,
}: {
    rows: Proforma[];
    /** The platform list (company column and filters); a company's page leaves it out. */
    showTenant?: boolean;
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const columns: AdminClientColumn<Proforma>[] = [
        {
            id: 'document',
            header: t('billing.docs.document'),
            hideable: false,
            sortValue: (f) => f.created_at,
            csv: (f) => f.number,
            cell: (f) => (
                <div data-reference={f.reference}>
                    <div className="font-medium">{f.number}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                        {f.reference_display} · {fmtDate(f.created_at)}
                    </div>
                </div>
            ),
        },
        ...(showTenant
            ? [
                  {
                      id: 'company',
                      header: t('billing.admin.subs.company'),
                      sortValue: (f: Proforma) => f.tenant?.name ?? '',
                      csv: (f: Proforma) => f.tenant?.name,
                      cell: (f: Proforma) =>
                          f.tenant ? (
                              <Link
                                  href={`/tenants/${f.tenant.id}`}
                                  className="hover:underline"
                              >
                                  {f.tenant.name}
                              </Link>
                          ) : (
                              '—'
                          ),
                  },
              ]
            : []),
        {
            id: 'kind',
            header: t('billing.docs.kind'),
            csv: (f) => f.kind,
            cell: (f) => (
                <span className="text-sm">
                    {t(`billing.proforma.kind.${f.kind}`)}
                    {f.renewal && ` · ${t('billing.proforma.renewal')}`}
                </span>
            ),
        },
        {
            id: 'total',
            header: t('billing.docs.total'),
            className: 'text-right',
            sortValue: (f) => Number(f.total),
            csv: (f) => f.total,
            cell: (f) => (
                <div className="tabular-nums">
                    {money(f.total, f.currency)}
                    {Number(f.paid) > 0 && f.status !== 'paid' && (
                        <div className="text-xs text-muted-foreground">
                            {t('billing.proforma.paid')}{' '}
                            {money(f.paid, f.currency)}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'due',
            header: t('admin.proformas.due'),
            sortValue: (f) => f.due_at,
            csv: (f) => f.due_at,
            cell: (f) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmtDate(f.due_at)}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('billing.docs.status'),
            sortValue: (f) => f.status,
            csv: (f) => f.status,
            cell: (f) => <ProformaStatusBadge status={f.status} />,
        },
    ];
    return (
        <div data-testid="admin-proformas">
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(f) => f.id}
                storageKey={
                    showTenant ? 'admin:proformas' : 'admin:tenant-proformas'
                }
                initialSort="-document"
                pageSize={showTenant ? 25 : 10}
                rowTestId="proforma-row"
                rowActions={(f) => (
                    <div className="flex justify-end gap-1">
                        {f.status === 'open' && Number(f.paid) === 0 && (
                            <ConfirmReason
                                testId="proforma-void"
                                label={t('billing.admin.proformas.void')}
                                title={t('billing.admin.proformas.voidReason')}
                                variant="ghost"
                                onConfirm={async (reason) => {
                                    const ok = notify(
                                        await voidProformaAction(f.id, reason),
                                    );
                                    if (ok) router.refresh();
                                    return ok;
                                }}
                            />
                        )}
                        <Button asChild size="icon-xs" variant="ghost">
                            <a
                                href={`/bff/billing/proformas/${f.id}/pdf`}
                                download
                                aria-label={t('billing.docs.download')}
                            >
                                <FileDown />
                            </a>
                        </Button>
                    </div>
                )}
                rowMenu={(f) => [
                    [
                        {
                            id: 'ref',
                            label: t('admin.proformas.copyReference'),
                            icon: Copy,
                            run: () =>
                                void navigator.clipboard.writeText(
                                    f.reference_display,
                                ),
                        },
                        ...(f.tenant
                            ? [
                                  {
                                      id: 'tenant',
                                      label: t('admin.onboardings.openCompany'),
                                      icon: Building2,
                                      run: () =>
                                          router.push(
                                              `/tenants/${f.tenant!.id}`,
                                          ),
                                  },
                              ]
                            : []),
                    ],
                ]}
                toolbar={
                    showTenant ? (
                        <>
                            <SearchBox
                                placeholder={t('admin.proformas.search')}
                            />
                            <StatusChips
                                allLabel={t('billing.admin.proformas.all')}
                                chips={(
                                    [
                                        'open',
                                        'partially_paid',
                                        'paid',
                                        'void',
                                    ] as const
                                ).map((s) => ({
                                    value: s,
                                    label: t(`billing.proforma.state.${s}`),
                                    tone:
                                        s === 'paid'
                                            ? 'good'
                                            : s === 'void'
                                              ? 'muted'
                                              : 'warn',
                                }))}
                            />
                            <DateRange />
                            <ClearFilters
                                keys={['q', 'status', 'from', 'to']}
                            />
                            <CsvButton
                                rows={rows}
                                columns={columns}
                                name="proformas"
                            />
                        </>
                    ) : undefined
                }
                empty={
                    <EmptyState
                        icon={<FileText />}
                        title={t('billing.admin.proformas.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
        </div>
    );
}
