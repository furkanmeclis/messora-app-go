'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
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

type Row = Schemas['CardPayment'];

const TONE: Record<Row['status'], string> = {
    pending: 'border-warning/50 bg-warning/10 text-warning',
    paid: 'border-success/40 bg-success/10 text-success',
    failed: 'border-destructive/40 bg-destructive/10 text-destructive',
};

/** Card payments with refund and PayTR's status inquiry. */
export function CardPaymentsTable({ rows }: { rows: Row[] }) {
    const t = useT();
    const money = useMoney();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [refund, setRefund] = useState<Row | null>(null);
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
                        {r.status === 'paid' &&
                            Number(r.refunded) <
                                Number(r.collected ?? r.amount) && (
                                <Button
                                    size="xs"
                                    variant="outline"
                                    onClick={() => {
                                        setAmount(r.collected ?? r.amount);
                                        setReason('');
                                        setRefund(r);
                                    }}
                                    data-testid="refund-card-payment"
                                >
                                    {t('cards.admin.payments.refund')}
                                </Button>
                            )}
                    </div>
                )}
            />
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
