'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import {
    BENEFIT_KINDS,
    validateBenefit,
    type BenefitDraft,
    type BenefitKind,
} from '@/lib/extension-benefit';
import { cn } from '@/lib/utils';

export type ExtensionOption = { key: string; name: string };

/**
 * The fields of an extension benefit (a code's or a referral tier's):
 * extension, free / percent / amount, its value and how many months.
 */
export function ExtensionBenefitFields({
    value,
    onChange,
    extensions,
    disabled,
    showErrors,
    idPrefix,
    className,
}: {
    value: BenefitDraft;
    onChange: (v: BenefitDraft) => void;
    extensions: ExtensionOption[];
    disabled?: boolean;
    showErrors?: boolean;
    idPrefix: string;
    className?: string;
}) {
    const t = useT();
    const errors = showErrors ? validateBenefit(value) : {};
    const set = (p: Partial<BenefitDraft>) => onChange({ ...value, ...p });
    const error = (k: keyof typeof errors) =>
        errors[k] && (
            <p className="text-xs text-destructive">
                {t(
                    k === 'extension'
                        ? 'market.admin.benefit.required'
                        : 'market.admin.benefit.invalid',
                )}
            </p>
        );
    return (
        <div
            className={cn('grid gap-3 sm:grid-cols-2', className)}
            data-testid="extension-benefit"
        >
            <div className="grid gap-1.5">
                <Label>{t('market.admin.benefit.extension')}</Label>
                <Select
                    value={value.extension}
                    onValueChange={(v) => set({ extension: v })}
                    disabled={disabled}
                >
                    <SelectTrigger data-testid="benefit-extension">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {extensions.map((e) => (
                            <SelectItem key={e.key} value={e.key}>
                                {e.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {error('extension')}
            </div>
            <div className="grid gap-1.5">
                <Label>{t('market.admin.benefit.benefit')}</Label>
                <Select
                    value={value.benefit}
                    onValueChange={(v) => set({ benefit: v as BenefitKind })}
                    disabled={disabled}
                >
                    <SelectTrigger data-testid="benefit-kind">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {BENEFIT_KINDS.map((k) => (
                            <SelectItem key={k} value={k}>
                                {t(`market.admin.benefit.kinds.${k}`)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {value.benefit === 'percent' && (
                <div className="grid gap-1.5">
                    <Label htmlFor={`${idPrefix}-percent`}>
                        {t('market.admin.benefit.percent')}
                    </Label>
                    <Input
                        id={`${idPrefix}-percent`}
                        value={value.percent}
                        inputMode="decimal"
                        disabled={disabled}
                        onChange={(e) => set({ percent: e.target.value })}
                    />
                    {error('percent')}
                </div>
            )}
            {value.benefit === 'amount' && (
                <div className="grid gap-1.5">
                    <Label htmlFor={`${idPrefix}-amount`}>
                        {t('market.admin.benefit.amount')}
                    </Label>
                    <Input
                        id={`${idPrefix}-amount`}
                        value={value.amount}
                        inputMode="decimal"
                        disabled={disabled}
                        onChange={(e) => set({ amount: e.target.value })}
                    />
                    {error('amount')}
                </div>
            )}
            <div className="grid gap-1.5">
                <Label htmlFor={`${idPrefix}-months`}>
                    {t('market.admin.benefit.months')}
                </Label>
                <Input
                    id={`${idPrefix}-months`}
                    value={value.months}
                    inputMode="numeric"
                    disabled={disabled}
                    onChange={(e) => set({ months: e.target.value })}
                />
                {error('months') || (
                    <p className="text-xs text-muted-foreground">
                        {t('market.admin.benefit.monthsHint')}
                    </p>
                )}
            </div>
        </div>
    );
}
