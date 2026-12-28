'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, Plus, Trash2 } from 'lucide-react';
import { CurrencySelect } from '@/components/billing';
import { notify } from '@/components/notify';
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
import { useT } from '@/i18n/client';
import { fromMinor, toMinor } from '@/lib/billing';
import type { Schemas } from '@/lib/types';
import { saveBillingSettingsAction } from '../../../billing-actions';

type Seller = Schemas['BillingSeller'];
type Pricing = Schemas['BillingPricing'];

const money = (v: string) => {
    const m = toMinor(v);
    return m === null ? v : fromMinor(m);
};

function Field({
    id,
    label,
    value,
    onChange,
    onWebsite,
    ...rest
}: {
    id: string;
    label: string;
    value: string | number;
    /** The website shows this field (GET /company). */
    onWebsite?: boolean;
    onChange: (v: string) => void;
} & Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value' | 'id'>) {
    const t = useT();
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id} className="flex-wrap">
                {label}
                {onWebsite && (
                    <Badge variant="secondary" className="font-normal">
                        <Globe /> {t('billing.admin.settings.onWebsite')}
                    </Badge>
                )}
            </Label>
            <Input
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                {...rest}
            />
        </div>
    );
}

function Card({
    title,
    children,
    onSave,
    pending,
    testId,
}: {
    title: string;
    children: React.ReactNode;
    onSave: () => void;
    pending: boolean;
    testId: string;
}) {
    const t = useT();
    return (
        <section
            className="rounded-2xl border bg-card shadow-xs"
            data-testid={testId}
        >
            <header className="border-b bg-muted/30 px-5 py-4 font-semibold">
                {title}
            </header>
            <div className="grid gap-4 p-5">{children}</div>
            <footer className="flex justify-end border-t px-5 py-3">
                <Button size="sm" onClick={onSave} disabled={pending}>
                    {t('common.save')}
                </Button>
            </footer>
        </section>
    );
}

export function BillingSettingsForm({
    settings,
}: {
    settings: Schemas['PlatformBillingSettings'];
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [seller, setSeller] = useState<Seller>(settings.seller);
    const [pricing, setPricing] = useState<Pricing>(settings.pricing);
    const s = (k: keyof Seller) => (v: string) =>
        setSeller({ ...seller, [k]: v });
    const n = (k: keyof Pricing) => (v: string) =>
        setPricing({ ...pricing, [k]: Number(v) || 0 });
    const save = (body: Schemas['UpdatePlatformBillingSettingsRequest']) =>
        start(async () => {
            if (notify(await saveBillingSettingsAction(body))) router.refresh();
        });
    const saveSeller = () =>
        save({
            seller: {
                ...seller,
                bank_accounts: seller.bank_accounts.map((b) => ({
                    ...b,
                    iban: b.iban.replace(/\s+/g, ''),
                })),
            },
        });
    const savePricing = () =>
        save({
            pricing: {
                ...pricing,
                ai_credit_packs: pricing.ai_credit_packs.map((x) => ({
                    ...x,
                    price: money(x.price),
                })),
            },
        });
    const banks = seller.bank_accounts;
    const setBank = (i: number, k: keyof Schemas['BankAccount'], v: string) =>
        setSeller({
            ...seller,
            bank_accounts: banks.map((b, j) =>
                j === i ? { ...b, [k]: v } : b,
            ),
        });
    const packs = pricing.ai_credit_packs;
    const setPack = (i: number, k: keyof Schemas['AICreditPack'], v: string) =>
        setPricing({
            ...pricing,
            ai_credit_packs: packs.map((x, j) =>
                j === i
                    ? { ...x, [k]: k === 'credits' ? Number(v) || 0 : v }
                    : x,
            ),
        });
    return (
        <div className="grid gap-6">
            <Card
                title={t('billing.admin.settings.seller')}
                onSave={saveSeller}
                pending={pending}
                testId="seller-settings"
            >
                <p className="text-sm text-muted-foreground">
                    {t('billing.admin.settings.websiteHint')}
                </p>
                <div className="grid items-start gap-3 sm:grid-cols-2">
                    <Field
                        id="s-company"
                        label={t('billing.admin.settings.companyName')}
                        value={seller.company_name}
                        onChange={s('company_name')}
                        onWebsite
                    />
                    <Field
                        id="s-tax-office"
                        label={t('billing.admin.settings.taxOffice')}
                        value={seller.tax_office}
                        onChange={s('tax_office')}
                        onWebsite
                    />
                    <Field
                        id="s-tax-number"
                        label={t('billing.admin.settings.taxNumber')}
                        value={seller.tax_number}
                        onChange={s('tax_number')}
                        onWebsite
                    />
                    <Field
                        id="s-mersis"
                        label={t('billing.admin.settings.mersis')}
                        value={seller.mersis_no ?? ''}
                        onChange={s('mersis_no')}
                        onWebsite
                    />
                    <Field
                        id="s-email"
                        label={t('billing.admin.settings.email')}
                        value={seller.email}
                        onChange={s('email')}
                    />
                    <Field
                        id="s-phone"
                        label={t('billing.admin.settings.phone')}
                        value={seller.phone}
                        onChange={s('phone')}
                        onWebsite
                    />
                    <Field
                        id="s-website"
                        label={t('billing.admin.settings.website')}
                        value={seller.website}
                        onChange={s('website')}
                    />
                    <Field
                        id="s-address"
                        label={t('billing.admin.settings.address')}
                        value={seller.address}
                        onChange={s('address')}
                        onWebsite
                    />
                    <Field
                        id="s-city"
                        label={t('billing.admin.settings.registeredCity')}
                        value={seller.registered_city ?? ''}
                        onChange={s('registered_city')}
                        maxLength={80}
                        onWebsite
                    />
                    <Field
                        id="s-registry-office"
                        label={t('billing.admin.settings.registryOffice')}
                        value={seller.trade_registry_office ?? ''}
                        onChange={s('trade_registry_office')}
                        maxLength={120}
                        onWebsite
                    />
                    <Field
                        id="s-registry-number"
                        label={t('billing.admin.settings.registryNumber')}
                        value={seller.trade_registry_number ?? ''}
                        onChange={s('trade_registry_number')}
                        maxLength={40}
                        onWebsite
                    />
                    <Field
                        id="s-kep"
                        label={t('billing.admin.settings.kep')}
                        value={seller.kep_address ?? ''}
                        onChange={s('kep_address')}
                        maxLength={254}
                        onWebsite
                    />
                    <Field
                        id="s-controller"
                        label={t('billing.admin.settings.controllerContact')}
                        value={seller.data_controller_contact ?? ''}
                        onChange={s('data_controller_contact')}
                        maxLength={200}
                        onWebsite
                    />
                </div>
                <Field
                    id="s-note"
                    label={t('billing.admin.settings.invoiceNote')}
                    value={seller.invoice_note}
                    onChange={s('invoice_note')}
                />
                <div className="grid gap-3">
                    <h3 className="text-sm font-medium">
                        {t('billing.admin.settings.banks')}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        {t('billing.admin.settings.banksHint')}
                    </p>
                    {banks.map((b, i) => (
                        <div
                            key={i}
                            className="grid items-end gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_2fr_7rem_auto]"
                            data-testid="bank-account"
                        >
                            <Field
                                id={`b-name-${i}`}
                                label={t('billing.admin.settings.bankName')}
                                value={b.bank_name}
                                onChange={(v) => setBank(i, 'bank_name', v)}
                            />
                            <Field
                                id={`b-holder-${i}`}
                                label={t('billing.admin.settings.holder')}
                                value={b.account_holder}
                                onChange={(v) =>
                                    setBank(i, 'account_holder', v)
                                }
                            />
                            <Field
                                id={`b-iban-${i}`}
                                label={t('billing.admin.settings.iban')}
                                value={b.iban}
                                onChange={(v) => setBank(i, 'iban', v)}
                                className="font-mono"
                            />
                            <div className="grid gap-1.5">
                                <Label htmlFor={`b-currency-${i}`}>
                                    {t('billing.admin.settings.bankCurrency')}
                                </Label>
                                <CurrencySelect
                                    id={`b-currency-${i}`}
                                    value={b.currency ?? 'TRY'}
                                    onValueChange={(v) =>
                                        setBank(i, 'currency', v)
                                    }
                                />
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t('billing.admin.settings.remove')}
                                onClick={() =>
                                    setSeller({
                                        ...seller,
                                        bank_accounts: banks.filter(
                                            (_, j) => j !== i,
                                        ),
                                    })
                                }
                            >
                                <Trash2 />
                            </Button>
                        </div>
                    ))}
                    {banks.length < 5 && (
                        <div>
                            <Button
                                variant="outline"
                                size="sm"
                                data-testid="add-bank"
                                onClick={() =>
                                    setSeller({
                                        ...seller,
                                        bank_accounts: [
                                            ...banks,
                                            {
                                                bank_name: '',
                                                account_holder:
                                                    seller.company_name,
                                                iban: '',
                                                currency: 'TRY',
                                            },
                                        ],
                                    })
                                }
                            >
                                <Plus /> {t('billing.admin.settings.addBank')}
                            </Button>
                        </div>
                    )}
                </div>
            </Card>

            <Card
                title={t('billing.admin.settings.pricing')}
                onSave={savePricing}
                pending={pending}
                testId="pricing-settings"
            >
                <label className="flex items-start gap-3 rounded-xl border p-3">
                    <Switch
                        checked={pricing.prices_include_tax}
                        data-testid="prices-include-tax"
                        onCheckedChange={(v) =>
                            setPricing({ ...pricing, prices_include_tax: v })
                        }
                    />
                    <span className="grid gap-0.5 text-sm">
                        <span className="font-medium">
                            {t('billing.admin.settings.includeTax')}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {t('billing.admin.settings.includeTaxHint')}
                        </span>
                    </span>
                </label>
                <div className="grid gap-1.5 sm:max-w-sm">
                    <Label htmlFor="p-try-rounding">
                        {t('billing.admin.settings.tryRounding')}
                    </Label>
                    <Select
                        value={pricing.try_rounding ?? 'lira'}
                        onValueChange={(v) =>
                            setPricing({
                                ...pricing,
                                try_rounding: v as Schemas['TryRounding'],
                            })
                        }
                    >
                        <SelectTrigger
                            id="p-try-rounding"
                            data-testid="try-rounding"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {(['kurus', 'lira', 'ten_lira'] as const).map(
                                (r) => (
                                    <SelectItem key={r} value={r}>
                                        {t(
                                            `billing.admin.settings.tryRoundingOption.${r}`,
                                        )}
                                    </SelectItem>
                                ),
                            )}
                        </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                        {t('billing.admin.settings.tryRoundingHint')}
                    </p>
                </div>
                <div className="grid items-start gap-3 sm:grid-cols-3">
                    <Field
                        id="p-lead"
                        label={t('billing.admin.settings.leadDays')}
                        value={pricing.renewal_lead_days}
                        onChange={n('renewal_lead_days')}
                        type="number"
                    />
                    <Field
                        id="p-due"
                        label={t('billing.admin.settings.dueDays')}
                        value={pricing.due_days}
                        onChange={n('due_days')}
                        type="number"
                    />
                    <Field
                        id="p-grace"
                        label={t('billing.admin.settings.graceDays')}
                        value={pricing.grace_days}
                        onChange={n('grace_days')}
                        type="number"
                    />
                    <Field
                        id="p-deletion"
                        label={t('billing.admin.settings.deletionDays')}
                        value={pricing.deletion_days}
                        onChange={n('deletion_days')}
                        type="number"
                    />
                    <Field
                        id="p-validity"
                        label={t('billing.admin.settings.validity')}
                        value={pricing.ai_credit_validity_months}
                        onChange={n('ai_credit_validity_months')}
                        type="number"
                    />
                </div>
                <div className="grid gap-3">
                    <h3 className="text-sm font-medium">
                        {t('billing.admin.settings.packs')}
                    </h3>
                    {packs.map((x, i) => (
                        <div
                            key={i}
                            className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"
                        >
                            <Field
                                id={`k-key-${i}`}
                                label={t('billing.admin.settings.packKey')}
                                value={x.key}
                                onChange={(v) => setPack(i, 'key', v)}
                            />
                            <Field
                                id={`k-credits-${i}`}
                                label={t('billing.admin.settings.packCredits')}
                                value={x.credits}
                                onChange={(v) => setPack(i, 'credits', v)}
                                type="number"
                            />
                            <Field
                                id={`k-price-${i}`}
                                label={t('billing.admin.settings.packPrice')}
                                value={x.price}
                                onChange={(v) => setPack(i, 'price', v)}
                                inputMode="decimal"
                            />
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t('billing.admin.settings.remove')}
                                onClick={() =>
                                    setPricing({
                                        ...pricing,
                                        ai_credit_packs: packs.filter(
                                            (_, j) => j !== i,
                                        ),
                                    })
                                }
                            >
                                <Trash2 />
                            </Button>
                        </div>
                    ))}
                    {packs.length < 10 && (
                        <div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    setPricing({
                                        ...pricing,
                                        ai_credit_packs: [
                                            ...packs,
                                            {
                                                key: `c${packs.length + 1}`,
                                                credits: 1000,
                                                price: '14.00',
                                            },
                                        ],
                                    })
                                }
                            >
                                <Plus /> {t('billing.admin.settings.addPack')}
                            </Button>
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
}
