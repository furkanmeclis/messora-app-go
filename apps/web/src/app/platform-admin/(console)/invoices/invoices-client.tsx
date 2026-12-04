'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, FileDown, ReceiptText } from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useMoney } from '@/components/billing';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { FileDrop } from '@/components/ui/file-drop';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { recordInvoiceAction } from '../../billing-actions';
import {
    ClearFilters,
    CsvButton,
    DateRange,
    DetailSheet,
    EmptyState,
    SearchBox,
    StatusChips,
    type AdminClientColumn,
} from '../admin-table';

type Invoice = Schemas['Invoice'];

/** Invoice records: official number, PDF upload and download (admin). */
export function InvoicesTable({
    rows,
    showTenant = true,
}: {
    rows: Invoice[];
    /** The platform list (company column and filters); a company's page leaves it out. */
    showTenant?: boolean;
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const [open, setOpen] = useState<Invoice | null>(null);
    const columns: AdminClientColumn<Invoice>[] = [
        {
            id: 'proforma',
            header: t('admin.invoices.proforma'),
            hideable: false,
            sortValue: (i) => i.created_at,
            csv: (i) => i.proforma_number,
            cell: (i) => (
                <div>
                    <div className="font-medium">{i.proforma_number}</div>
                    <div className="text-xs text-muted-foreground">
                        {fmtDate(i.created_at)}
                    </div>
                </div>
            ),
        },
        ...(showTenant
            ? [
                  {
                      id: 'company',
                      header: t('billing.admin.subs.company'),
                      sortValue: (i: Invoice) => i.tenant?.name ?? '',
                      csv: (i: Invoice) => i.tenant?.name,
                      cell: (i: Invoice) =>
                          i.tenant ? (
                              <Link
                                  href={`/tenants/${i.tenant.id}`}
                                  className="hover:underline"
                              >
                                  {i.tenant.name}
                              </Link>
                          ) : (
                              '—'
                          ),
                  },
              ]
            : []),
        {
            id: 'total',
            header: t('billing.docs.total'),
            className: 'text-right',
            sortValue: (i) => Number(i.total),
            csv: (i) => i.total,
            cell: (i) => (
                <span className="tabular-nums">
                    {money(i.total, i.currency)}
                </span>
            ),
        },
        {
            id: 'official',
            header: t('billing.admin.invoices.number'),
            csv: (i) => i.official_number,
            cell: (i) =>
                i.official_number ? (
                    <span className="font-mono text-xs">
                        {i.official_number}
                        {i.issued_on && ` · ${fmtDate(i.issued_on)}`}
                    </span>
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'status',
            header: t('billing.docs.status'),
            sortValue: (i) => i.status,
            csv: (i) => i.status,
            cell: (i) => (
                <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">
                        {t(`billing.docs.invoiceState.${i.status}`)}
                    </Badge>
                    <Badge variant="outline">
                        {i.issuer === 'manual'
                            ? t('billing.docs.issuedManually')
                            : i.issuer}
                    </Badge>
                </div>
            ),
        },
    ];
    return (
        <div data-testid="admin-invoices">
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(i) => i.id}
                storageKey={
                    showTenant ? 'admin:invoices' : 'admin:tenant-invoices'
                }
                initialSort="-proforma"
                rowTestId="admin-invoice"
                onRowClick={setOpen}
                rowActions={(i) =>
                    i.has_pdf ? (
                        <Button asChild size="icon-xs" variant="ghost">
                            <a
                                href={`/bff/billing/invoices/${i.id}/pdf`}
                                download
                                aria-label={t('billing.docs.download')}
                            >
                                <FileDown />
                            </a>
                        </Button>
                    ) : (
                        <Button
                            size="xs"
                            variant="outline"
                            onClick={() => setOpen(i)}
                        >
                            {t('billing.admin.invoices.record')}
                        </Button>
                    )
                }
                rowMenu={(i) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(i),
                        },
                    ],
                ]}
                toolbar={
                    showTenant ? (
                        <>
                            <SearchBox
                                placeholder={t('admin.invoices.search')}
                            />
                            <StatusChips
                                allLabel={t('billing.admin.invoices.all')}
                                allValue="all"
                                fallback="pending"
                                chips={(['pending', 'issued'] as const).map(
                                    (s) => ({
                                        value: s,
                                        label: t(
                                            `billing.docs.invoiceState.${s}`,
                                        ),
                                        tone: s === 'issued' ? 'good' : 'warn',
                                    }),
                                )}
                            />
                            <DateRange />
                            <ClearFilters keys={['q', 'from', 'to']} />
                            <CsvButton
                                rows={rows}
                                columns={columns}
                                name="invoices"
                            />
                        </>
                    ) : undefined
                }
                empty={
                    <EmptyState
                        icon={<ReceiptText />}
                        title={t('billing.admin.invoices.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={open?.proforma_number}
                description={open?.tenant?.name}
            >
                {open && (
                    <InvoiceRow
                        key={open.id}
                        invoice={open}
                        onDone={() => setOpen(null)}
                    />
                )}
            </DetailSheet>
        </div>
    );
}

function InvoiceRow({
    invoice: i,
    onDone,
}: {
    invoice: Invoice;
    onDone?: () => void;
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const [number, setNumber] = useState(i.official_number ?? '');
    const [issuedOn, setIssuedOn] = useState(
        i.issued_on ?? new Date().toISOString().slice(0, 10),
    );
    const eq = i.try_equivalent;
    const [rate, setRate] = useState(eq?.rate ?? '');
    const [rateOn, setRateOn] = useState(eq?.rate_on ?? '');
    const dollars = i.currency === 'USD';
    const [pending, start] = useTransition();
    const record = () =>
        start(async () => {
            if (
                notify(
                    await recordInvoiceAction(i.id, {
                        official_number: number.trim(),
                        issued_on: issuedOn,
                        ...(dollars && rate.trim()
                            ? {
                                  try_rate: rate.trim().replace(',', '.'),
                                  try_rate_on: rateOn || issuedOn,
                              }
                            : {}),
                    }),
                )
            ) {
                router.refresh();
                onDone?.();
            }
        });
    const upload = (file: File) =>
        start(async () => {
            const res = await fetch(`/bff/billing/invoices/${i.id}/pdf`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/pdf' },
                body: file,
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as {
                    error?: { message?: string };
                } | null;
                toast.error(body?.error?.message ?? `HTTP ${res.status}`);
                return;
            }
            toast.success(t('billing.admin.invoices.uploaded'));
            router.refresh();
        });
    return (
        <article
            className="grid gap-4"
            data-testid="admin-invoice-detail"
            data-status={i.status}
        >
            <div className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{i.proforma_number}</span>
                    {i.tenant && (
                        <Link
                            href={`/tenants/${i.tenant.id}`}
                            className="text-sm hover:underline"
                        >
                            {i.tenant.name}
                        </Link>
                    )}
                    <Badge variant="outline">
                        {t(`billing.docs.invoiceState.${i.status}`)}
                    </Badge>
                    <Badge variant="outline">
                        {i.issuer === 'manual'
                            ? t('billing.docs.issuedManually')
                            : i.issuer}
                    </Badge>
                </div>
                <div className="text-sm text-muted-foreground">
                    {money(i.total, i.currency)} · {fmtDate(i.created_at)}
                    {i.official_number &&
                        ` · ${t('billing.docs.official', { number: i.official_number })}`}
                </div>
            </div>
            <div className="grid gap-2">
                <Input
                    aria-label={t('billing.admin.invoices.number')}
                    placeholder={t('billing.admin.invoices.number')}
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                />
                <DatePicker
                    value={issuedOn}
                    onValueChange={setIssuedOn}
                    placeholder={t('billing.admin.invoices.issuedOn')}
                />
                {dollars && (
                    <div className="grid gap-2 rounded-xl border p-3">
                        <Label htmlFor={`try-rate-${i.id}`}>
                            {t('billing.admin.invoices.tryRate')}
                        </Label>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <Input
                                id={`try-rate-${i.id}`}
                                inputMode="decimal"
                                value={rate}
                                onChange={(e) => setRate(e.target.value)}
                            />
                            <DatePicker
                                value={rateOn}
                                onValueChange={setRateOn}
                                placeholder={t(
                                    'billing.admin.invoices.tryRateOn',
                                )}
                            />
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {eq
                                ? t('billing.admin.invoices.tryTotal', {
                                      total: money(eq.total, 'TRY'),
                                  })
                                : t('billing.admin.invoices.tryRateHint')}
                        </p>
                    </div>
                )}
                <Button
                    size="sm"
                    disabled={pending || !number.trim() || !issuedOn}
                    onClick={record}
                >
                    {t('billing.admin.invoices.record')}
                </Button>
                <FileDrop
                    compact
                    name="invoice-pdf"
                    accept="application/pdf,.pdf"
                    file={null}
                    disabled={pending}
                    hint={t('billing.admin.invoices.upload')}
                    onFile={(f) => f && upload(f)}
                />
                {i.has_pdf && (
                    <Button asChild size="icon-xs" variant="ghost">
                        <a
                            href={`/bff/billing/invoices/${i.id}/pdf`}
                            download
                            aria-label={t('billing.docs.download')}
                        >
                            <FileDown />
                        </a>
                    </Button>
                )}
            </div>
        </article>
    );
}
