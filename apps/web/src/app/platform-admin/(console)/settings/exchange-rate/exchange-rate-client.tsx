'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../../admin-table';
import {
    fetchFXAction,
    manualFXAction,
    saveFXSettingsAction,
} from '../../../card-actions';

type Rate = Schemas['FXRate'];

export function ExchangeRate({ fx }: { fx: Schemas['FXOverview'] }) {
    const t = useT();
    const fmtDate = useFormatDate();
    const fmt = useFormatDateTime();
    const { amount } = useNumbers();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [manual, setManual] = useState('');
    const run = (fn: () => Promise<Parameters<typeof notify>[0]>) =>
        start(async () => {
            if (notify(await fn())) router.refresh();
        });
    const s = fx.settings;
    const columns: ClientColumn<Rate>[] = [
        {
            id: 'day',
            header: t('cards.admin.fx.day'),
            cell: (r) => fmtDate(r.day),
            sortValue: (r) => r.day,
        },
        {
            id: 'currency',
            header: t('cards.admin.fx.currency'),
            cell: (r) => r.currency,
            sortValue: (r) => r.currency,
        },
        {
            id: 'source',
            header: t('cards.admin.fx.source'),
            cell: (r) => (
                <span className="flex items-center gap-2">
                    {t(`cards.admin.fx.sources.${r.source}`)}
                    {r.bulletin && (
                        <span className="text-xs text-muted-foreground">
                            {r.bulletin}
                        </span>
                    )}
                </span>
            ),
        },
        {
            id: 'rate',
            header: t('cards.admin.fx.rate'),
            cell: (r) => (
                <span className="flex items-center gap-2 font-mono">
                    {amount(r.rate)}
                    {r.applied && (
                        <Badge variant="outline">
                            {t('cards.admin.fx.inEffect')}
                        </Badge>
                    )}
                </span>
            ),
        },
        {
            id: 'fs',
            header: t('cards.admin.fx.forexSelling'),
            cell: (r) => amount(r.forex_selling),
            defaultHidden: true,
        },
        {
            id: 'bs',
            header: t('cards.admin.fx.banknoteSelling'),
            cell: (r) => amount(r.banknote_selling),
            defaultHidden: true,
        },
        {
            id: 'created',
            header: t('cards.admin.callbacks.received'),
            cell: (r) => fmt(r.created_at),
            sortValue: (r) => r.created_at,
        },
    ];
    return (
        <div className="grid gap-6" data-testid="exchange-rate">
            <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2 rounded-2xl border bg-card p-5">
                    <span className="text-xs text-muted-foreground">
                        {t('cards.admin.fx.current')}
                    </span>
                    <span
                        className="font-mono text-3xl font-semibold"
                        data-testid="fx-current"
                    >
                        {amount(fx.usd_try)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                        USD → TRY
                        {fx.updated_at &&
                            ' · ' +
                                t('cards.admin.fx.updated', {
                                    date: fmt(fx.updated_at),
                                })}
                    </span>
                    {fx.last_bulletin_day && (
                        <span className="text-xs text-muted-foreground">
                            {t('cards.admin.fx.lastBulletin', {
                                date: fmtDate(fx.last_bulletin_day),
                            })}
                        </span>
                    )}
                    <div>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => run(fetchFXAction)}
                            data-testid="fx-fetch"
                        >
                            <RefreshCw />
                            {t('cards.admin.fx.fetch')}
                        </Button>
                    </div>
                </div>
                <div className="grid gap-4 rounded-2xl border bg-card p-5">
                    <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="fx-auto">
                            {t('cards.admin.fx.auto')}
                        </Label>
                        <Switch
                            id="fx-auto"
                            checked={s.auto}
                            disabled={pending}
                            onCheckedChange={(v) =>
                                run(() =>
                                    saveFXSettingsAction({ ...s, auto: v }),
                                )
                            }
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="fx-type">
                            {t('cards.admin.fx.rateType')}
                        </Label>
                        <Select
                            value={s.rate_type}
                            disabled={pending}
                            onValueChange={(v) =>
                                run(() =>
                                    saveFXSettingsAction({
                                        ...s,
                                        rate_type:
                                            v as Schemas['FXSettings']['rate_type'],
                                    }),
                                )
                            }
                        >
                            <SelectTrigger id="fx-type">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="forex_selling">
                                    {t('cards.admin.fx.forexSelling')}
                                </SelectItem>
                                <SelectItem value="banknote_selling">
                                    {t('cards.admin.fx.banknoteSelling')}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="fx-manual">
                            {t('cards.admin.fx.manual')}
                        </Label>
                        <div className="flex gap-2">
                            <Input
                                id="fx-manual"
                                inputMode="decimal"
                                placeholder="42.18"
                                value={manual}
                                onChange={(e) => setManual(e.target.value)}
                            />
                            <Button
                                disabled={
                                    pending ||
                                    !/^\d{1,6}([.,]\d{1,6})?$/.test(
                                        manual.trim(),
                                    )
                                }
                                onClick={() =>
                                    run(() =>
                                        manualFXAction(
                                            manual.trim().replace(',', '.'),
                                        ),
                                    )
                                }
                            >
                                {t('cards.admin.fx.apply')}
                            </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t('cards.admin.fx.manualHint')}
                        </p>
                    </div>
                </div>
            </div>
            {fx.last_fetch_error && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {t('cards.admin.fx.fetchError', {
                            error: fx.last_fetch_error,
                        })}
                    </AlertDescription>
                </Alert>
            )}
            <section className="grid gap-3">
                <h2 className="text-lg font-semibold">
                    {t('cards.admin.fx.history')}
                </h2>
                <ClientDataTable
                    rows={fx.history}
                    columns={columns}
                    rowId={(r) => r.id}
                    storageKey="admin-fx-history"
                    initialSort="-created"
                    empty={
                        <EmptyState title={t('cards.admin.fx.historyEmpty')} />
                    }
                />
            </section>
        </div>
    );
}
