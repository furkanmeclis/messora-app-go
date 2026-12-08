'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DatePicker } from '@/components/ui/date-picker';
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
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useLocale, useT } from '@/i18n/client';
import { countryName, countryOptions } from '@/lib/countries';
import type { Schemas } from '@/lib/types';
import {
    deleteTaxRateAction,
    saveTaxRateAction,
} from '../../../billing-actions';

type Rate = Schemas['TaxRate'];

/** The choice for every country without a rate of its own. */
const OTHERS = '*';

const blank = {
    id: '',
    country: 'TR',
    name: '',
    rate_percent: '',
    valid_from: '',
    valid_to: '',
    is_default: false,
    exemption_code: '',
    exemption_note: '',
};

/** The taxes of what is sold, by the buyer's country. */
export function TaxRates({ rates }: { rates: Rate[] }) {
    const t = useT();
    const locale = useLocale();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const [v, setV] = useState<typeof blank | null>(null);
    const countries = useMemo(
        () => [
            { value: OTHERS, label: t('billing.admin.taxes.others') },
            ...countryOptions(locale),
        ],
        [locale, t],
    );
    const where = (r: Rate) =>
        r.country
            ? countryName(r.country, locale)
            : t('billing.admin.taxes.others');
    const save = () =>
        start(async () => {
            if (!v) return;
            const r = await saveTaxRateAction(v.id || null, {
                country: v.country === OTHERS ? null : v.country,
                name: v.name.trim(),
                rate_percent: v.rate_percent.trim().replace(',', '.'),
                valid_from: v.valid_from || null,
                valid_to: v.valid_to || null,
                is_default: v.is_default,
                exemption_code: v.exemption_code.trim() || null,
                exemption_note: v.exemption_note.trim(),
            });
            if (notify(r)) {
                setV(null);
                router.refresh();
            }
        });
    const remove = async (r: Rate) => {
        if (
            !(await ask({
                title: t('billing.admin.taxes.deleteConfirm', {
                    name: r.name,
                    country: where(r),
                }),
                description: t('billing.admin.taxes.deleteHint'),
                destructive: true,
            }))
        ) {
            return;
        }
        start(async () => {
            if (notify(await deleteTaxRateAction(r.id))) router.refresh();
        });
    };
    const valid =
        !!v &&
        v.name.trim() !== '' &&
        /^\d{1,3}([.,]\d{1,2})?$/.test(v.rate_percent.trim()) &&
        (v.exemption_code.trim() === '' ||
            (/^\d{3}$/.test(v.exemption_code.trim()) &&
                Number(v.rate_percent.trim().replace(',', '.')) === 0));
    return (
        <section
            className="rounded-2xl border bg-card shadow-xs"
            data-testid="tax-rates"
        >
            <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-5 py-4">
                <div className="grid gap-1">
                    <h2 className="font-semibold">
                        {t('billing.admin.taxes.title')}
                    </h2>
                    <p className="max-w-3xl text-sm text-muted-foreground">
                        {t('billing.admin.taxes.description')}
                    </p>
                </div>
                <Button
                    size="sm"
                    variant="outline"
                    data-testid="add-tax-rate"
                    onClick={() => setV(blank)}
                >
                    <Plus /> {t('billing.admin.taxes.add')}
                </Button>
            </header>
            <div className="p-5">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>
                                {t('billing.admin.taxes.country')}
                            </TableHead>
                            <TableHead>
                                {t('billing.admin.taxes.name')}
                            </TableHead>
                            <TableHead>
                                {t('billing.admin.taxes.rate')}
                            </TableHead>
                            <TableHead>
                                {t('billing.admin.taxes.validity')}
                            </TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rates.map((r) => (
                            <TableRow
                                key={r.id}
                                data-testid="tax-rate"
                                data-country={r.country ?? OTHERS}
                            >
                                <TableCell>
                                    <span className="flex flex-wrap items-center gap-2">
                                        {where(r)}
                                        {r.is_default && (
                                            <Badge variant="outline">
                                                {t(
                                                    'billing.admin.taxes.default',
                                                )}
                                            </Badge>
                                        )}
                                        {!r.active && (
                                            <Badge
                                                variant="outline"
                                                className="text-muted-foreground"
                                            >
                                                {t(
                                                    'billing.admin.taxes.inactive',
                                                )}
                                            </Badge>
                                        )}
                                    </span>
                                </TableCell>
                                <TableCell>{r.name}</TableCell>
                                <TableCell className="tabular-nums">
                                    {r.rate_percent} %
                                    {r.exemption_code && (
                                        <Badge
                                            variant="outline"
                                            className="ml-2"
                                            title={r.exemption_note}
                                        >
                                            {t('billing.admin.taxes.exempt', {
                                                code: r.exemption_code,
                                            })}
                                        </Badge>
                                    )}
                                </TableCell>
                                <TableCell className="text-muted-foreground">
                                    {r.valid_from || r.valid_to
                                        ? `${r.valid_from ? fmtDate(r.valid_from) : '…'} – ${r.valid_to ? fmtDate(r.valid_to) : '…'}`
                                        : t('billing.admin.taxes.always')}
                                </TableCell>
                                <TableCell className="text-right whitespace-nowrap">
                                    <Button
                                        size="icon-xs"
                                        variant="ghost"
                                        aria-label={t(
                                            'billing.admin.taxes.edit',
                                        )}
                                        onClick={() =>
                                            setV({
                                                id: r.id,
                                                country: r.country ?? OTHERS,
                                                name: r.name,
                                                rate_percent: r.rate_percent,
                                                valid_from: r.valid_from ?? '',
                                                valid_to: r.valid_to ?? '',
                                                is_default: r.is_default,
                                                exemption_code:
                                                    r.exemption_code ?? '',
                                                exemption_note:
                                                    r.exemption_note,
                                            })
                                        }
                                    >
                                        <Pencil />
                                    </Button>
                                    <Button
                                        size="icon-xs"
                                        variant="ghost"
                                        disabled={pending}
                                        aria-label={t(
                                            'billing.admin.taxes.delete',
                                        )}
                                        onClick={() => remove(r)}
                                    >
                                        <Trash2 />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
            <Dialog open={v !== null} onOpenChange={(o) => !o && setV(null)}>
                <DialogContent>
                    {v && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    {v.id
                                        ? t('billing.admin.taxes.edit')
                                        : t('billing.admin.taxes.add')}
                                </DialogTitle>
                                <DialogDescription>
                                    {t('billing.admin.taxes.frozen')}
                                </DialogDescription>
                            </DialogHeader>
                            <div className="grid gap-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="tax-country">
                                        {t('billing.admin.taxes.country')}
                                    </Label>
                                    <Combobox
                                        id="tax-country"
                                        options={countries}
                                        value={v.country}
                                        onValueChange={(country) =>
                                            setV({ ...v, country })
                                        }
                                        aria-label={t(
                                            'billing.admin.taxes.country',
                                        )}
                                    />
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="tax-name">
                                            {t('billing.admin.taxes.name')}
                                        </Label>
                                        <Input
                                            id="tax-name"
                                            value={v.name}
                                            maxLength={40}
                                            placeholder="KDV, VAT, MwSt."
                                            onChange={(e) =>
                                                setV({
                                                    ...v,
                                                    name: e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="tax-rate">
                                            {t('billing.admin.taxes.rate')} (%)
                                        </Label>
                                        <Input
                                            id="tax-rate"
                                            inputMode="decimal"
                                            value={v.rate_percent}
                                            onChange={(e) =>
                                                setV({
                                                    ...v,
                                                    rate_percent:
                                                        e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="tax-from">
                                            {t('billing.admin.taxes.from')}
                                        </Label>
                                        <DatePicker
                                            id="tax-from"
                                            value={v.valid_from}
                                            onValueChange={(valid_from) =>
                                                setV({ ...v, valid_from })
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="tax-to">
                                            {t('billing.admin.taxes.to')}
                                        </Label>
                                        <DatePicker
                                            id="tax-to"
                                            value={v.valid_to}
                                            onValueChange={(valid_to) =>
                                                setV({ ...v, valid_to })
                                            }
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="tax-exemption-code">
                                            {t(
                                                'billing.admin.taxes.exemptionCode',
                                            )}
                                        </Label>
                                        <Input
                                            id="tax-exemption-code"
                                            inputMode="numeric"
                                            maxLength={3}
                                            placeholder="302"
                                            value={v.exemption_code}
                                            onChange={(e) =>
                                                setV({
                                                    ...v,
                                                    exemption_code:
                                                        e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="tax-exemption-note">
                                            {t(
                                                'billing.admin.taxes.exemptionNote',
                                            )}
                                        </Label>
                                        <Input
                                            id="tax-exemption-note"
                                            maxLength={200}
                                            value={v.exemption_note}
                                            onChange={(e) =>
                                                setV({
                                                    ...v,
                                                    exemption_note:
                                                        e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <p className="text-xs text-muted-foreground sm:col-span-2">
                                        {t('billing.admin.taxes.exemptionHint')}
                                    </p>
                                </div>
                                <label className="flex items-start gap-3 rounded-xl border p-3">
                                    <Switch
                                        checked={v.is_default}
                                        onCheckedChange={(is_default) =>
                                            setV({ ...v, is_default })
                                        }
                                    />
                                    <span className="grid gap-0.5 text-sm">
                                        <span className="font-medium">
                                            {t('billing.admin.taxes.default')}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {t(
                                                'billing.admin.taxes.defaultHint',
                                            )}
                                        </span>
                                    </span>
                                </label>
                            </div>
                            <DialogFooter>
                                <Button
                                    onClick={save}
                                    disabled={pending || !valid}
                                    data-testid="save-tax-rate"
                                >
                                    {t('common.save')}
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </section>
    );
}
