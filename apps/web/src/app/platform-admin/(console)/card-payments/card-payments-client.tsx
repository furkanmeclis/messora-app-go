'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useMoney } from '@/components/billing';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    cardPaymentStatusAction,
    refundCardPaymentAction,
} from '../../card-actions';
import { DetailSheet, EmptyState, Facts } from '../admin-table';

type Row = Schemas['CardPayment'];

const TONE: Record<Row['status'], string> = {
    pending: 'border-warning/50 bg-warning/10 text-warning',
    paid: 'border-success/40 bg-success/10 text-success',
    failed: 'border-destructive/40 bg-destructive/10 text-destructive',
};

/** Card payments with refund and PayTR's status inquiry. */
export function CardPaymentsTable({
    rows,
    filtered,
}: {
    rows: Row[];
    /** A filter is on: an empty list then means "no match". */
    filtered: boolean;
}) {
    const t = useT();
    const money = useMoney();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [refund, setRefund] = useState<Row | null>(null);
    const [open, setOpen] = useState<Row | null>(null);
    const refundable = (r: Row) =>
        r.status === 'paid' &&
        Number(r.refunded) < Number(r.collected ?? r.amount);
    const startRefund = (r: Row) => {
        setAmount(r.collected ?? r.amount);
        setReason('');
        setOpen(null);
        setRefund(r);
    };
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const ask = (r: Row) =>
        start(async () => {
            const res = await cardPaymentStatusAction(r.id);
            if (!res.ok) {
                notify(res);
                return;
            }
            toast.info(
                t('cards.admin.payments.inquiryResult', {
                    state: res.data.paid
                        ? t('cards.admin.payments.paidState')
                        : t('cards.admin.payments.notPaidState'),
                    collected: money(res.data.collected, r.currency),
                    refunded: money(res.data.refunded, r.currency),
                }),
            );
        });
    const doRefund = () =>
        start(async () => {
            if (!refund) return;
            if (
                notify(
                    await refundCardPaymentAction(refund.id, {
                        amount: amount.trim(),
                        reason: reason.trim(),
                    }),
                )
            ) {
                setRefund(null);
                router.refresh();
            }
        });
    const columns: ClientColumn<Row>[] = [
        {
            id: 'created',
            header: t('cards.admin.callbacks.received'),
            cell: (r) => fmt(r.created_at),
            sortValue: (r) => r.created_at,
        },
        {
            id: 'company',
            header: t('cards.admin.callbacks.company'),
            cell: (r) => r.tenant?.name ?? '—',
            sortValue: (r) => r.tenant?.name ?? '',
        },
        {
            id: 'proforma',
            header: t('cards.admin.payments.proforma'),
            cell: (r) => (
                <div className="grid">
                    <span>{r.proforma_number}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                        {r.merchant_oid}
                    </span>
                </div>
            ),
            sortValue: (r) => r.proforma_number,
        },
        {
            id: 'kind',
            header: t('cards.admin.callbacks.status'),
            cell: (r) => (
                <div className="grid gap-1">
                    <span className="text-xs">
                        {t(`cards.admin.payments.kind.${r.kind}`)}
                    </span>
                    {r.kind === 'recurring' && (
                        <span className="text-xs text-muted-foreground">
                            {t('cards.admin.payments.attempt', {
                                n: String(r.attempt),
                            })}
                            {r.next_attempt_at &&
                                ' · ' +
                                    t('cards.admin.payments.nextAttempt', {
                                        date: fmt(r.next_attempt_at),
                                    })}
                        </span>
                    )}
                </div>
            ),
        },
        {
            id: 'amount',
            header: t('cards.admin.callbacks.amount'),
            cell: (r) => (
                <div className="grid">
                    <span>{money(r.collected ?? r.amount, r.currency)}</span>
                    {Number(r.refunded) > 0 && (
                        <span className="text-xs text-muted-foreground">
                            {t('cards.admin.payments.refunded', {
                                amount: money(r.refunded, r.currency),
                            })}
                        </span>
                    )}
                </div>
            ),
            sortValue: (r) => Number(r.amount),
        },
        {
            id: 'status',
            header: t('cards.admin.callbacks.outcome'),
            cell: (r) => (
                <Badge
                    variant="outline"
                    className={cn(TONE[r.status])}
                    title={r.failed_reason || undefined}
                    data-status={r.status}
                >
                    {t(`cards.admin.payments.status.${r.status}`)}
                    {r.test_mode && ' · test'}
                </Badge>
            ),
            sortValue: (r) => r.status,
        },
    ];
    return (
        <>
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="admin-card-payments"
                initialSort="-created"
                searchText={(r) =>
                    `${r.merchant_oid} ${r.proforma_number} ${r.tenant?.name ?? ''}`
                }
                rowTestId="card-payment"
                empty={
                    filtered ? (
                        <EmptyState title={t('table.noMatch')} />
                    ) : (
                        <EmptyState
                            icon={<CreditCard />}
                            title={t('cards.admin.payments.empty')}
                        />
                    )
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
                onRowClick={setOpen}
                rowActions={(r) => (
                    <div className="flex gap-1">
                        <Button
                            size="xs"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => ask(r)}
                        >
                            {t('cards.admin.payments.inquiry')}
                        </Button>
                        {refundable(r) && (
                            <Button
                                size="xs"
                                variant="outline"
                                onClick={() => startRefund(r)}
                                data-testid="refund-card-payment"
                            >
                                {t('cards.admin.payments.refund')}
                            </Button>
                        )}
                    </div>
                )}
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={open?.proforma_number}
                description={open?.tenant?.name}
                footer={
                    open && (
                        <>
                            <Button
                                variant="outline"
                                disabled={pending}
                                onClick={() => ask(open)}
                            >
                                {t('cards.admin.payments.inquiry')}
                            </Button>
                            {refundable(open) && (
                                <Button onClick={() => startRefund(open)}>
                                    {t('cards.admin.payments.refund')}
                                </Button>
                            )}
                        </>
                    )
                }
            >
                {open && (
                    <Facts
                        items={[
                            {
                                label: t('cards.admin.callbacks.outcome'),
                                value: (
                                    <Badge
                                        variant="outline"
                                        className={cn(TONE[open.status])}
                                    >
                                        {t(
                                            `cards.admin.payments.status.${open.status}`,
                                        )}
                                    </Badge>
                                ),
                            },
                            {
                                label: t('cards.admin.callbacks.order'),
                                value: open.merchant_oid,
                                mono: true,
                            },
                            {
                                label: t('cards.admin.payments.kindLabel'),
                                value:
                                    t(
                                        `cards.admin.payments.kind.${open.kind}`,
                                    ) +
                                    (open.kind === 'recurring'
                                        ? ' · ' +
                                          t('cards.admin.payments.attempt', {
                                              n: String(open.attempt),
                                          })
                                        : ''),
                            },
                            {
                                label: t('cards.admin.callbacks.amount'),
                                value: money(
                                    open.collected ?? open.amount,
                                    open.currency,
                                ),
                            },
                            ...(Number(open.refunded) > 0
                                ? [
                                      {
                                          label: t(
                                              'cards.admin.payments.refundedLabel',
                                          ),
                                          value: money(
                                              open.refunded,
                                              open.currency,
                                          ),
                                      },
                                  ]
                                : []),
                            {
                                label: t('cards.admin.callbacks.received'),
                                value: fmt(open.created_at),
                            },
                            ...(open.next_attempt_at
                                ? [
                                      {
                                          label: t(
                                              'cards.admin.payments.nextAttemptLabel',
                                          ),
                                          value: fmt(open.next_attempt_at),
                                      },
                                  ]
                                : []),
                            ...(open.failed_reason
                                ? [
                                      {
                                          label: t(
                                              'cards.admin.payments.failedReason',
                                          ),
                                          value: open.failed_reason,
                                      },
                                  ]
                                : []),
                            ...(open.test_mode
                                ? [
                                      {
                                          label: t(
                                              'cards.admin.paytr.testMode',
                                          ),
                                          value: '✓',
                                      },
                                  ]
                                : []),
                        ]}
                    />
                )}
            </DetailSheet>
            <Dialog
                open={refund !== null}
                onOpenChange={(o) => !o && setRefund(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('cards.admin.payments.refundTitle')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('cards.admin.payments.refundBody')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <div className="grid gap-2">
                            <Label htmlFor="refund-amount">
                                {t('cards.admin.payments.refundAmount', {
                                    currency: refund?.currency ?? 'USD',
                                })}
                            </Label>
                            <Input
                                id="refund-amount"
                                value={amount}
                                inputMode="decimal"
                                onChange={(e) => setAmount(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="refund-reason">
                                {t('cards.admin.payments.refundReason')}
                            </Label>
                            <Input
                                id="refund-reason"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            onClick={doRefund}
                            disabled={pending || reason.trim().length < 3}
                        >
                            {t('cards.admin.payments.refund')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
