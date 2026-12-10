'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ticket, X } from 'lucide-react';
import { toast } from 'sonner';
import { useMoney } from '@/components/billing';
import { useCodeSummary } from '@/components/promo-codes';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { Section } from '../section';
import { previewCodeAction, redeemCodeAction } from './actions';

/** An applied discount code and its quote for each plan. */
export type AppliedCode = {
    code: string;
    preview: Schemas['PromoCodePreview'];
};

/**
 * The discount code field of the plan choice: checks the code against
 * the plans shown and hands the quotes to the plan cards.
 */
export function CheckoutCode({
    applied,
    onApplied,
    quote,
}: {
    applied: AppliedCode | null;
    onApplied: (a: AppliedCode | null) => void;
    /** Quotes the plans for a code (the current cycle and tiers). */
    quote: (
        code: string,
    ) => Promise<Awaited<ReturnType<typeof previewCodeAction>>>;
}) {
    const t = useT();
    const summary = useCodeSummary();
    const [code, setCode] = useState('');
    const [pending, start] = useTransition();
    const apply = () =>
        start(async () => {
            const r = await quote(code.trim());
            if (!notify(r)) return;
            if (r.data.kind !== 'percent' && r.data.kind !== 'fixed') {
                toast.info(t('codes.checkout.bonus'));
                return;
            }
            onApplied({ code: r.data.code, preview: r.data });
        });
    if (applied) {
        return (
            <div
                className="flex flex-wrap items-center gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm"
                data-testid="checkout-code-applied"
            >
                <Ticket className="size-4 text-success" />
                {t('codes.checkout.applied', {
                    code: applied.code,
                    summary: summary(applied.preview),
                })}
                <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => onApplied(null)}
                    aria-label={t('codes.checkout.remove')}
                >
                    <X />
                    {t('codes.checkout.remove')}
                </Button>
            </div>
        );
    }
    return (
        <form
            className="flex max-w-md items-center gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) apply();
            }}
        >
            <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('codes.checkout.placeholder')}
                aria-label={t('codes.checkout.label')}
                autoComplete="off"
                lang="en"
                className="uppercase placeholder:normal-case"
                data-testid="checkout-code"
            />
            <Button
                type="submit"
                variant="outline"
                disabled={pending || !code.trim()}
                data-testid="checkout-code-apply"
            >
                {t('codes.checkout.apply')}
            </Button>
        </form>
    );
}

/** Billing → Redeem a code: bonus codes, and the workspace's codes. */
export function RedeemCodes({
    redemptions,
    canManage,
}: {
    redemptions: Schemas['PromoRedemption'][];
    canManage: boolean;
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const summary = useCodeSummary();
    const router = useRouter();
    const [code, setCode] = useState('');
    const [pending, start] = useTransition();
    const redeem = () =>
        start(async () => {
            const r = await redeemCodeAction(code.trim());
            if (!notify(r)) return;
            toast.success(
                t('codes.redeem.done', {
                    code: r.data.code,
                    summary: summary(r.data),
                }),
            );
            setCode('');
            router.refresh();
        });
    const progress = (r: Schemas['PromoRedemption']) => {
        if (r.kind !== 'percent' && r.kind !== 'fixed') {
            if (r.reward.trial_ends_at)
                return t('codes.redeem.trialUntil', {
                    date: fmtDate(r.reward.trial_ends_at),
                });
            if (r.reward.feature_expires_at)
                return t('codes.redeem.featureUntil', {
                    date: fmtDate(r.reward.feature_expires_at),
                });
            return '';
        }
        return r.periods_total
            ? t('codes.redeem.periods', {
                  used: String(r.periods_used),
                  total: String(r.periods_total),
              })
            : t('codes.redeem.periodsForever', {
                  used: String(r.periods_used),
              });
    };
    return (
        <Section
            title={t('codes.redeem.title')}
            description={t('codes.redeem.description')}
        >
            {canManage && (
                <form
                    className="flex max-w-md items-center gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (code.trim()) redeem();
                    }}
                >
                    <Input
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder={t('codes.redeem.placeholder')}
                        aria-label={t('codes.redeem.placeholder')}
                        autoComplete="off"
                        lang="en"
                        className="uppercase placeholder:normal-case"
                        data-testid="redeem-code"
                    />
                    <Button
                        type="submit"
                        disabled={pending || !code.trim()}
                        data-testid="redeem-code-submit"
                    >
                        {t('codes.redeem.button')}
                    </Button>
                </form>
            )}
            {redemptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('codes.redeem.none')}
                </p>
            ) : (
                <Table data-testid="redemptions">
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('codes.redeem.code')}</TableHead>
                            <TableHead>{t('codes.redeem.benefit')}</TableHead>
                            <TableHead>{t('codes.redeem.status')}</TableHead>
                            <TableHead className="text-right">
                                {t('codes.redeem.saved')}
                            </TableHead>
                            <TableHead>{t('codes.redeem.date')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {redemptions.map((r) => (
                            <TableRow key={r.id} data-code={r.code}>
                                <TableCell className="font-mono">
                                    {r.code}
                                </TableCell>
                                <TableCell>
                                    <div className="grid">
                                        <span>{summary(r)}</span>
                                        <span className="text-xs text-muted-foreground">
                                            {progress(r)}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Badge variant="outline">
                                        {t(`codes.status.${r.status}`)}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    {Number(r.discount_total) > 0
                                        ? money(r.discount_total, 'USD')
                                        : Number(r.discount_total_try) > 0
                                          ? money(r.discount_total_try, 'TRY')
                                          : '—'}
                                </TableCell>
                                <TableCell>{fmtDate(r.created_at)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
}
