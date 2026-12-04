'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Eye, Landmark } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { toast } from 'sonner';
import { CurrencySelect, useMoney } from '@/components/billing';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { FileDrop } from '@/components/ui/file-drop';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import { fromMinor, toMinor } from '@/lib/billing';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    ignoreTransferAction,
    matchTransferAction,
    recordTransferAction,
} from '../../billing-actions';
import { ReasonButton } from '../billing-ui';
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

type Transfer = Schemas['BankTransfer'];
type Proforma = Schemas['Proforma'];

const today = () => new Date().toISOString().slice(0, 10);

export function PaymentsClient({ transfers }: { transfers: Transfer[] }) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const [open, setOpen] = useState<Transfer | null>(null);
    const [pending, start] = useTransition();
    const confirmMatch = (tr: Transfer) =>
        start(async () => {
            if (
                notify(
                    await matchTransferAction(tr.id, {
                        proforma_id: tr.suggested_proforma!.id,
                    }),
                )
            )
                router.refresh();
        });
    const columns: AdminClientColumn<Transfer>[] = [
        {
            id: 'amount',
            header: t('admin.payments.amount'),
            hideable: false,
            sortValue: (tr) => Number(tr.amount),
            csv: (tr) => tr.amount,
            cell: (tr) => (
                <span className="font-semibold tabular-nums">
                    {money(tr.amount, tr.currency)}
                </span>
            ),
        },
        {
            id: 'received',
            header: t('admin.payments.received'),
            sortValue: (tr) => tr.received_on,
            csv: (tr) => tr.received_on,
            cell: (tr) => (
                <span className="text-sm whitespace-nowrap">
                    {fmtDate(tr.received_on)}
                </span>
            ),
        },
        {
            id: 'sender',
            header: t('admin.payments.sender'),
            sortValue: (tr) => tr.sender_name,
            csv: (tr) => tr.sender_name,
            cell: (tr) => (
                <div className="min-w-0 text-sm">
                    {tr.sender_name || '—'}
                    {tr.sender_iban && (
                        <div className="font-mono text-xs text-muted-foreground">
                            {tr.sender_iban}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'description',
            header: t('admin.payments.description'),
            csv: (tr) => tr.description,
            cell: (tr) => (
                <div className="max-w-72 text-sm">
                    <p className="truncate" title={tr.description}>
                        {tr.description || '—'}
                    </p>
                    {tr.reference && (
                        <p className="font-mono text-xs text-muted-foreground">
                            {tr.reference}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'status',
            header: t('admin.table.status'),
            sortValue: (tr) => tr.status,
            csv: (tr) => tr.status,
            cell: (tr) => (
                <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">
                        {t(`billing.admin.payments.status.${tr.status}`)}
                    </Badge>
                    {tr.source === 'csv' && (
                        <Badge variant="outline">CSV</Badge>
                    )}
                </div>
            ),
        },
        {
            id: 'match',
            header: t('admin.payments.match'),
            hideable: false,
            csv: (tr) => tr.tenant?.name ?? tr.suggested_proforma?.number,
            cell: (tr) => (
                <div
                    data-testid="transfer"
                    data-status={tr.status}
                    data-reference={tr.reference ?? ''}
                    className="min-w-56"
                >
                    {tr.status === 'matched' && tr.tenant ? (
                        <span className="text-sm text-success">
                            {t('billing.admin.payments.matchedTo', {
                                tenant: tr.tenant.name,
                            })}
                        </span>
                    ) : tr.status === 'unmatched' && tr.suggested_proforma ? (
                        <div
                            className="flex items-center gap-2"
                            data-testid="suggestion"
                            data-suggestion={tr.suggestion ?? ''}
                        >
                            <Badge
                                variant="outline"
                                className={cn(
                                    tr.suggestion === 'reference_amount'
                                        ? 'border-success/40 text-success'
                                        : 'border-warning/50 text-warning',
                                )}
                            >
                                {tr.suggestion &&
                                    t(
                                        `billing.admin.payments.suggestion.${tr.suggestion}`,
                                    )}
                            </Badge>
                            <span className="truncate text-xs text-muted-foreground">
                                {tr.suggested_proforma.tenant?.name} ·{' '}
                                {tr.suggested_proforma.number}
                            </span>
                            <Button
                                size="xs"
                                className="ml-auto"
                                disabled={pending}
                                data-testid="confirm-match"
                                onClick={() => confirmMatch(tr)}
                            >
                                <Check /> {t('billing.admin.payments.confirm')}
                            </Button>
                        </div>
                    ) : tr.status === 'unmatched' ? (
                        <Button
                            size="xs"
                            variant="outline"
                            onClick={() => setOpen(tr)}
                        >
                            {tr.candidates.length > 0
                                ? t('admin.payments.candidates', {
                                      count: tr.candidates.length,
                                  })
                                : t('admin.payments.matchManually')}
                        </Button>
                    ) : (
                        <span className="text-xs text-muted-foreground">
                            {tr.note || '—'}
                        </span>
                    )}
                </div>
            ),
        },
    ];
    return (
        <div className="grid gap-6">
            <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
                <RecordForm />
                <ImportCSV />
            </div>
            <div data-testid="transfers">
                <ClientDataTable
                    rows={transfers}
                    columns={columns}
                    rowId={(tr) => tr.id}
                    storageKey="admin:transfers"
                    initialSort="-received"
                    rowTestId="transfer-row"
                    onRowClick={setOpen}
                    rowMenu={(tr) => [
                        [
                            {
                                id: 'open',
                                label: t('admin.table.details'),
                                icon: Eye,
                                run: () => setOpen(tr),
                            },
                        ],
                    ]}
                    toolbar={
                        <>
                            <SearchBox
                                placeholder={t('admin.payments.search')}
                            />
                            <StatusChips
                                allLabel={t(
                                    'billing.admin.payments.filter.all',
                                )}
                                allValue="all"
                                fallback="unmatched"
                                chips={(
                                    ['unmatched', 'matched', 'ignored'] as const
                                ).map((s) => ({
                                    value: s,
                                    label: t(
                                        `billing.admin.payments.filter.${s}`,
                                    ),
                                    tone:
                                        s === 'unmatched'
                                            ? 'warn'
                                            : s === 'matched'
                                              ? 'good'
                                              : 'muted',
                                }))}
                            />
                            <DateRange />
                            <ClearFilters keys={['q', 'from', 'to']} />
                            <CsvButton
                                rows={transfers}
                                columns={columns}
                                name="bank-transfers"
                            />
                        </>
                    }
                    empty={
                        <EmptyState
                            icon={<Landmark />}
                            title={t('billing.admin.payments.empty')}
                        />
                    }
                    noMatch={<EmptyState title={t('table.noMatch')} />}
                />
            </div>
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={open ? money(open.amount, open.currency) : ''}
                description={
                    open
                        ? `${fmtDate(open.received_on)}${open.sender_name ? ' · ' + open.sender_name : ''}`
                        : undefined
                }
            >
                {open && <TransferCard transfer={open} bare />}
            </DetailSheet>
        </div>
    );
}

function RecordForm() {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const empty = {
        amount: '',
        received_on: today(),
        sender_name: '',
        sender_iban: '',
        description: '',
        reference: '',
        note: '',
    };
    const [v, setV] = useState(empty);
    const [currency, setCurrency] = useState<Schemas['BillingCurrency']>('USD');
    const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
        setV({ ...v, [k]: e.target.value });
    const minor = toMinor(v.amount);
    const submit = () =>
        start(async () => {
            if (minor === null || minor <= 0) return;
            const r = await recordTransferAction({
                amount: fromMinor(minor),
                currency,
                received_on: v.received_on,
                sender_name: v.sender_name || undefined,
                sender_iban: v.sender_iban || undefined,
                description: v.description || undefined,
                reference: v.reference || undefined,
                note: v.note || undefined,
            });
            if (notify(r)) {
                setV(empty);
                router.refresh();
            }
        });
    const field = (
        k: keyof typeof v,
        label: string,
        props: React.ComponentProps<typeof Input> = {},
    ) => (
        <div className="grid gap-1.5">
            <Label htmlFor={`tr-${k}`}>{label}</Label>
            <Input
                id={`tr-${k}`}
                name={k}
                value={v[k]}
                onChange={set(k)}
                {...props}
            />
        </div>
    );
    return (
        <section
            className="rounded-2xl border bg-card p-5 shadow-xs"
            data-testid="record-transfer"
        >
            <h2 className="mb-4 font-semibold">
                {t('billing.admin.payments.record')}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {field('amount', t('billing.admin.payments.amount'), {
                    inputMode: 'decimal',
                    placeholder: '82.80',
                })}
                <div className="grid gap-1.5">
                    <Label htmlFor="tr-currency">
                        {t('billing.admin.payments.currency')}
                    </Label>
                    <CurrencySelect
                        id="tr-currency"
                        value={currency}
                        onValueChange={setCurrency}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="tr-received_on">
                        {t('billing.admin.payments.receivedOn')}
                    </Label>
                    <DatePicker
                        id="tr-received_on"
                        value={v.received_on}
                        onValueChange={(d) => setV({ ...v, received_on: d })}
                    />
                </div>
                {field('sender_name', t('billing.admin.payments.sender'))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {field(
                    'description',
                    t('billing.admin.payments.descriptionField'),
                )}
                {field('reference', t('billing.admin.payments.reference'))}
                {field('sender_iban', t('billing.admin.payments.senderIban'))}
                {field('note', t('billing.admin.payments.note'))}
            </div>
            <div className="mt-4 flex justify-end">
                <Button
                    onClick={submit}
                    disabled={pending || minor === null || minor <= 0}
                    data-testid="record-transfer-submit"
                >
                    {t('billing.admin.payments.save')}
                </Button>
            </div>
        </section>
    );
}

function ImportCSV() {
    const t = useT();
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [currency, setCurrency] = useState<Schemas['BillingCurrency']>('USD');
    const upload = async (file: File) => {
        setBusy(true);
        try {
            const res = await fetch(
                `/bff/billing/transfers?currency=${currency}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/csv' },
                    body: file,
                },
            );
            const body = (await res.json().catch(() => null)) as {
                data?: Schemas['BankTransferImport'];
                error?: { message?: string };
            } | null;
            if (!res.ok || !body?.data) {
                toast.error(body?.error?.message ?? `HTTP ${res.status}`);
                return;
            }
            const d = body.data;
            toast.success(
                t('billing.admin.payments.imported', {
                    created: d.created,
                    duplicates: d.duplicates,
                }),
            );
            for (const e of d.errors.slice(0, 5)) {
                toast.warning(
                    t('billing.admin.payments.importErrors', {
                        line: e.line,
                        message: e.message,
                    }),
                );
            }
            router.refresh();
        } finally {
            setBusy(false);
        }
    };
    return (
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
            <h2 className="mb-2 font-semibold">
                {t('billing.admin.payments.import')}
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
                {t('billing.admin.payments.importHint')}
            </p>
            <div className="mb-3 grid gap-1.5">
                <Label htmlFor="import-currency">
                    {t('billing.admin.payments.statementCurrency')}
                </Label>
                <CurrencySelect
                    id="import-currency"
                    value={currency}
                    onValueChange={setCurrency}
                />
            </div>
            <FileDrop
                name="statement"
                accept=".csv,text/csv"
                file={null}
                disabled={busy}
                onFile={(f) => {
                    if (f) void upload(f);
                }}
            />
        </section>
    );
}

function ProformaLine({ f }: { f: Proforma }) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    return (
        <span className="text-sm">
            {f.tenant && (
                <Link
                    href={`/tenants/${f.tenant.id}`}
                    className="font-medium hover:underline"
                >
                    {f.tenant.name}
                </Link>
            )}{' '}
            · {f.number} · {t(`billing.proforma.kind.${f.kind}`)} ·{' '}
            {money(f.due, f.currency)} ·{' '}
            {t('billing.proforma.due', { date: fmtDate(f.due_at) })}
        </span>
    );
}

function TransferCard({
    transfer: tr,
    bare = false,
}: {
    transfer: Transfer;
    /** In the detail sheet: no list test ids. */
    bare?: boolean;
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [proformaId, setProformaId] = useState('');
    const [tenantId, setTenantId] = useState('');
    const match = (body: Schemas['MatchBankTransferRequest']) =>
        start(async () => {
            if (notify(await matchTransferAction(tr.id, body)))
                router.refresh();
        });
    const s = tr.suggestion;
    return (
        <article
            className={cn(!bare && 'rounded-2xl border bg-card p-4 shadow-xs')}
            data-testid={bare ? 'transfer-detail' : 'transfer'}
            data-status={tr.status}
            data-reference={tr.reference ?? ''}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-semibold">
                            {money(tr.amount, tr.currency)}
                        </span>
                        <span className="text-sm text-muted-foreground">
                            {fmtDate(tr.received_on)}
                            {tr.sender_name && ` · ${tr.sender_name}`}
                        </span>
                        <Badge variant="outline">
                            {t(`billing.admin.payments.status.${tr.status}`)}
                        </Badge>
                        {tr.source === 'csv' && (
                            <Badge variant="outline">CSV</Badge>
                        )}
                    </div>
                    {tr.description && (
                        <p className="text-sm break-all">{tr.description}</p>
                    )}
                    {tr.reference && (
                        <p className="font-mono text-xs text-muted-foreground">
                            {tr.reference}
                        </p>
                    )}
                    {tr.status === 'matched' && tr.tenant && (
                        <p className="text-sm text-success">
                            {t('billing.admin.payments.matchedTo', {
                                tenant: tr.tenant.name,
                            })}
                        </p>
                    )}
                    {tr.note && (
                        <p className="text-xs text-muted-foreground">
                            {tr.note}
                        </p>
                    )}
                </div>
                {tr.status === 'unmatched' && (
                    <ReasonButton
                        label={t('billing.admin.payments.ignore')}
                        title={t('billing.admin.payments.ignoreReason')}
                        variant="ghost"
                        onConfirm={async (reason) => {
                            const ok = notify(
                                await ignoreTransferAction(tr.id, reason),
                            );
                            if (ok) router.refresh();
                            return ok;
                        }}
                    />
                )}
            </div>
            {tr.status === 'unmatched' && (
                <div className="mt-3 grid gap-3 border-t pt-3">
                    {tr.suggested_proforma ? (
                        <div
                            className={cn(
                                'flex flex-wrap items-center gap-3 rounded-xl px-3 py-2',
                                s === 'reference_amount'
                                    ? 'bg-success/10'
                                    : 'bg-warning/10',
                            )}
                            data-testid={bare ? undefined : 'suggestion'}
                            data-suggestion={s ?? ''}
                        >
                            <Badge
                                variant="outline"
                                className={cn(
                                    s === 'reference_amount'
                                        ? 'border-success/40 text-success'
                                        : 'border-warning/50 text-warning',
                                )}
                            >
                                {s &&
                                    t(`billing.admin.payments.suggestion.${s}`)}
                            </Badge>
                            <ProformaLine f={tr.suggested_proforma} />
                            <Button
                                size="sm"
                                className="ml-auto"
                                disabled={pending}
                                data-testid={
                                    bare
                                        ? 'detail-confirm-match'
                                        : 'confirm-match'
                                }
                                onClick={() =>
                                    match({
                                        proforma_id: tr.suggested_proforma!.id,
                                    })
                                }
                            >
                                <Check /> {t('billing.admin.payments.confirm')}
                            </Button>
                        </div>
                    ) : tr.candidates.length > 0 ? (
                        <div className="grid gap-2" data-testid="candidates">
                            <p className="text-sm text-muted-foreground">
                                {t('billing.admin.payments.candidates')}
                            </p>
                            {tr.candidates.map((c) => (
                                <div
                                    key={c.id}
                                    className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/40 px-3 py-2"
                                >
                                    <ProformaLine f={c} />
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="ml-auto"
                                        disabled={pending}
                                        onClick={() =>
                                            match({ proforma_id: c.id })
                                        }
                                    >
                                        {t('billing.admin.payments.confirm')}
                                    </Button>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t('billing.admin.payments.noSuggestion')}
                        </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="flex items-end gap-2">
                            <div className="grid flex-1 gap-1.5">
                                <Label htmlFor={`pf-${tr.id}`}>
                                    {t('billing.admin.payments.matchTo')}
                                </Label>
                                <Input
                                    id={`pf-${tr.id}`}
                                    placeholder={t(
                                        'billing.admin.payments.proformaId',
                                    )}
                                    value={proformaId}
                                    onChange={(e) =>
                                        setProformaId(e.target.value)
                                    }
                                    className="font-mono text-xs"
                                />
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={pending || !proformaId.trim()}
                                onClick={() =>
                                    match({ proforma_id: proformaId.trim() })
                                }
                            >
                                {t('billing.admin.payments.confirm')}
                            </Button>
                        </div>
                        <div className="flex items-end gap-2">
                            <div className="grid flex-1 gap-1.5">
                                <Label htmlFor={`tn-${tr.id}`}>
                                    {t('billing.admin.payments.toCredit')}
                                </Label>
                                <Input
                                    id={`tn-${tr.id}`}
                                    placeholder={t(
                                        'billing.admin.payments.tenantId',
                                    )}
                                    value={tenantId}
                                    onChange={(e) =>
                                        setTenantId(e.target.value)
                                    }
                                    className="font-mono text-xs"
                                />
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={pending || !tenantId.trim()}
                                onClick={() =>
                                    match({ tenant_id: tenantId.trim() })
                                }
                            >
                                {t('billing.admin.payments.confirm')}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </article>
    );
}
