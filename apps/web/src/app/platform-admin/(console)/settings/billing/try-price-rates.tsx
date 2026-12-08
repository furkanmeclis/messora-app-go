'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { useMoney } from '@/components/billing';
import { useConfirm } from '@/components/confirm';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    deleteTryPriceRateAction,
    setTryPriceRateAction,
} from '../../../billing-actions';

type Rates = Schemas['TryPriceRates'];
type Rate = Schemas['TryPriceRate'];

/** A day as YYYY-MM-DD in Istanbul. */
function istanbulDay(d: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Istanbul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(d);
}

function addDays(day: string, n: number): string {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/**
 * The TL price rate: lira per dollar the TL price list of buyers in
 * Türkiye is made with, kept for a period (Decree No. 32: no foreign
 * currency prices for Turkish residents, no live rate per payment).
 */
export function TryPriceRates({ rates }: { rates: Rates }) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const fmtDateTime = useFormatDateTime();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const today = istanbulDay(new Date());
    const [fromTcmb, setFromTcmb] = useState(rates.tcmb !== null);
    const [rate, setRate] = useState('');
    const [margin, setMargin] = useState('0');
    const [from, setFrom] = useState('');
    const [next, setNext] = useState(addDays(today, 15));
    const [note, setNote] = useState('');
    const cur = rates.current;
    const overdue = cur?.next_update_on != null && cur.next_update_on < today;
    const sourceOf = (r: Rate) =>
        r.source === 'tcmb'
            ? t('billing.admin.tryRate.fromTcmbOf', {
                  rate: r.tcmb_buying ?? '',
                  day: r.tcmb_day ? fmtDate(r.tcmb_day) : '',
                  margin: r.margin_percent,
              })
            : t('billing.admin.tryRate.manual');
    const typed = rate.trim().replace(',', '.');
    const marginValue = margin.trim().replace(',', '.') || '0';
    const valid =
        next !== '' &&
        (fromTcmb
            ? rates.tcmb !== null &&
              /^\d{1,2}([.]\d{1,2})?$/.test(marginValue) &&
              Number(marginValue) <= 50
            : /^\d{1,5}([.]\d{1,6})?$/.test(typed) && Number(typed) > 0);
    // The rate a TCMB prefill would set (to four decimals), shown first.
    const preview =
        fromTcmb && rates.tcmb
            ? (
                  Number(rates.tcmb.forex_buying) *
                  (1 + Number(marginValue) / 100)
              ).toFixed(4)
            : null;
    const save = () =>
        start(async () => {
            const r = await setTryPriceRateAction({
                ...(fromTcmb
                    ? { from_tcmb: true, margin_percent: marginValue }
                    : { from_tcmb: false, rate: typed }),
                // A later day starts at midnight in Istanbul; today is now.
                valid_from:
                    from && from > today ? `${from}T00:00:00+03:00` : null,
                next_update_on: next,
                ...(note.trim() ? { note: note.trim() } : {}),
            });
            if (notify(r)) {
                setRate('');
                setFrom('');
                setNote('');
                router.refresh();
            }
        });
    const remove = async (r: Rate) => {
        if (
            !(await ask({
                title: t('billing.admin.tryRate.deleteConfirm', {
                    rate: r.rate,
                    day: fmtDateTime(r.valid_from),
                }),
                destructive: true,
            }))
        ) {
            return;
        }
        start(async () => {
            if (notify(await deleteTryPriceRateAction(r.id))) router.refresh();
        });
    };
    return (
        <section
            className="rounded-2xl border bg-card shadow-xs"
            data-testid="try-price-rates"
        >
            <header className="grid gap-1 border-b bg-muted/30 px-5 py-4">
                <h2 className="font-semibold">
                    {t('billing.admin.tryRate.title')}
                </h2>
                <p className="max-w-3xl text-sm text-muted-foreground">
                    {t('billing.admin.tryRate.description')}
                </p>
            </header>
            <div className="grid gap-6 p-5">
                {cur ? (
                    <div
                        className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4"
                        data-testid="try-rate-current"
                    >
                        <div className="grid gap-1">
                            <span className="text-xs text-muted-foreground">
                                {t('billing.admin.tryRate.current')}
                            </span>
                            <span className="text-2xl font-semibold tabular-nums">
                                1 USD = {cur.rate} TL
                            </span>
                            <span className="text-sm text-muted-foreground">
                                {t('billing.admin.tryRate.since', {
                                    at: fmtDateTime(cur.valid_from),
                                })}{' '}
                                · {sourceOf(cur)}
                            </span>
                            {cur.note && (
                                <span className="text-sm text-muted-foreground">
                                    {cur.note}
                                </span>
                            )}
                        </div>
                        <div className="grid gap-1 text-sm sm:text-right">
                            {cur.next_update_on && (
                                <span>
                                    {t('billing.admin.tryRate.nextUpdate', {
                                        day: fmtDate(cur.next_update_on),
                                    })}{' '}
                                    {overdue && (
                                        <Badge
                                            variant="outline"
                                            className="border-warning/50 text-warning"
                                        >
                                            {t('billing.admin.tryRate.overdue')}
                                        </Badge>
                                    )}
                                </span>
                            )}
                            {rates.example && (
                                <span className="text-muted-foreground">
                                    {t('billing.admin.tryRate.example', {
                                        usd: money(rates.example.usd, 'USD'),
                                        try: money(rates.example.try, 'TRY'),
                                    })}
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    <p
                        className="rounded-xl border border-warning/50 bg-warning/10 p-4 text-sm"
                        data-testid="try-rate-none"
                    >
                        {t('billing.admin.tryRate.none')}
                    </p>
                )}

                <div className="grid gap-4 rounded-xl border p-4">
                    <h3 className="text-sm font-medium">
                        {t('billing.admin.tryRate.set')}
                    </h3>
                    <label className="flex items-start gap-3">
                        <Switch
                            checked={fromTcmb}
                            disabled={rates.tcmb === null}
                            data-testid="try-rate-from-tcmb"
                            onCheckedChange={setFromTcmb}
                        />
                        <span className="grid gap-0.5 text-sm">
                            <span className="font-medium">
                                {t('billing.admin.tryRate.prefill')}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {rates.tcmb
                                    ? t('billing.admin.tryRate.tcmbLatest', {
                                          rate: rates.tcmb.forex_buying,
                                          day: fmtDate(rates.tcmb.day),
                                      })
                                    : t('billing.admin.tryRate.tcmbMissing')}
                            </span>
                        </span>
                    </label>
                    <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {fromTcmb ? (
                            <div className="grid gap-1.5">
                                <Label htmlFor="try-margin">
                                    {t('billing.admin.tryRate.margin')}
                                </Label>
                                <Input
                                    id="try-margin"
                                    inputMode="decimal"
                                    value={margin}
                                    onChange={(e) => setMargin(e.target.value)}
                                />
                                {preview && (
                                    <span className="text-xs text-muted-foreground">
                                        = {preview} TL
                                    </span>
                                )}
                            </div>
                        ) : (
                            <div className="grid gap-1.5">
                                <Label htmlFor="try-rate">
                                    {t('billing.admin.tryRate.rate')}
                                </Label>
                                <Input
                                    id="try-rate"
                                    inputMode="decimal"
                                    placeholder="42.50"
                                    value={rate}
                                    data-testid="try-rate-input"
                                    onChange={(e) => setRate(e.target.value)}
                                />
                            </div>
                        )}
                        <div className="grid gap-1.5">
                            <Label htmlFor="try-from">
                                {t('billing.admin.tryRate.from')}
                            </Label>
                            <DatePicker
                                id="try-from"
                                value={from}
                                onValueChange={setFrom}
                            />
                            <span className="text-xs text-muted-foreground">
                                {t('billing.admin.tryRate.fromHint')}
                            </span>
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="try-next">
                                {t('billing.admin.tryRate.next')}
                            </Label>
                            <DatePicker
                                id="try-next"
                                value={next}
                                onValueChange={setNext}
                            />
                            <span className="flex gap-2 text-xs">
                                {[15, 30].map((n) => (
                                    <button
                                        key={n}
                                        type="button"
                                        className="text-primary hover:underline"
                                        onClick={() =>
                                            setNext(addDays(from || today, n))
                                        }
                                    >
                                        {t('billing.admin.tryRate.inDays', {
                                            n: String(n),
                                        })}
                                    </button>
                                ))}
                            </span>
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="try-note">
                                {t('billing.admin.tryRate.note')}
                            </Label>
                            <Input
                                id="try-note"
                                maxLength={500}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                            />
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {t('billing.admin.tryRate.consumerHint')}
                    </p>
                    <div>
                        <Button
                            onClick={save}
                            disabled={pending || !valid}
                            data-testid="save-try-rate"
                        >
                            {t('billing.admin.tryRate.save')}
                        </Button>
                    </div>
                </div>

                {rates.scheduled.length + rates.history.length > 0 && (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('billing.admin.tryRate.rate')}
                                </TableHead>
                                <TableHead>
                                    {t('billing.admin.tryRate.validFrom')}
                                </TableHead>
                                <TableHead>
                                    {t('billing.admin.tryRate.source')}
                                </TableHead>
                                <TableHead>
                                    {t('billing.admin.tryRate.setAt')}
                                </TableHead>
                                <TableHead />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {[...rates.scheduled, ...rates.history].map((r) => (
                                <TableRow
                                    key={r.id}
                                    data-testid="try-rate-row"
                                    data-state={r.state}
                                >
                                    <TableCell className="tabular-nums">
                                        {r.rate}
                                        {r.state === 'scheduled' && (
                                            <Badge
                                                variant="outline"
                                                className="ml-2"
                                            >
                                                {t(
                                                    'billing.admin.tryRate.scheduled',
                                                )}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {fmtDateTime(r.valid_from)}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {sourceOf(r)}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {fmtDateTime(r.created_at)}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {r.state === 'scheduled' && (
                                            <Button
                                                size="icon-xs"
                                                variant="ghost"
                                                disabled={pending}
                                                aria-label={t(
                                                    'billing.admin.tryRate.delete',
                                                )}
                                                onClick={() => remove(r)}
                                            >
                                                <Trash2 />
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </div>
        </section>
    );
}
