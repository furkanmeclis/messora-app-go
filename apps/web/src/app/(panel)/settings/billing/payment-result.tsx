import Link from 'next/link';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PaymentResultRefresh } from './payment-result-refresh';

/*
 * The return pages of a card payment (PayTR's merchant_ok_url and
 * merchant_fail_url, English addresses): /settings/billing/payment-success
 * and /settings/billing/payment-failed. What they show comes from Messora
 * (PayTR's callback), never from the address: a success page still waits
 * for the confirmation.
 */
export async function PaymentResultPage({
    order,
    failedPage,
}: {
    order: string | undefined;
    failedPage: boolean;
}) {
    await requirePermission('settings.read');
    const t = await getT();
    let cp: Schemas['CardPayment'] | null = null;
    if (order && /^[A-Za-z0-9]{1,64}$/.test(order)) {
        try {
            cp = (
                await api<Schemas['CardPayment']>(
                    `/billing/card-payments/${encodeURIComponent(order)}`,
                )
            ).data;
        } catch (e) {
            if (!(e instanceof ApiError) || e.status !== 404) throw e;
        }
    }
    const state = !cp
        ? 'missing'
        : cp.status === 'paid'
          ? 'paid'
          : cp.status === 'failed' || failedPage
            ? 'failed'
            : 'pending';
    const Icon =
        state === 'paid' ? CheckCircle2 : state === 'pending' ? Clock : XCircle;
    return (
        <div
            className="mx-auto grid max-w-lg gap-4 rounded-2xl border bg-card p-8 text-center"
            data-testid="payment-result"
            data-state={state}
        >
            <PaymentResultRefresh poll={state === 'pending'} />
            <Icon
                className={
                    state === 'paid'
                        ? 'mx-auto size-12 text-success'
                        : state === 'pending'
                          ? 'mx-auto size-12 text-primary'
                          : 'mx-auto size-12 text-destructive'
                }
            />
            <h1 className="text-xl font-semibold">
                {state === 'paid'
                    ? t('cards.result.successTitle')
                    : state === 'pending'
                      ? t('cards.result.pendingTitle')
                      : t('cards.result.failedTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
                {state === 'paid' && cp
                    ? t('cards.result.success', { number: cp.proforma_number })
                    : state === 'pending'
                      ? t('cards.result.pending')
                      : state === 'missing'
                        ? t('cards.result.notFound')
                        : t('cards.result.failed')}
            </p>
            {state === 'failed' && cp?.failed_reason && (
                <p className="text-sm">
                    {t('cards.result.reason', { reason: cp.failed_reason })}
                </p>
            )}
            <Button asChild className="mx-auto">
                <Link
                    href={
                        state === 'failed'
                            ? '/settings/billing#open-proformas'
                            : '/settings/billing'
                    }
                >
                    {t(
                        state === 'failed'
                            ? 'cards.result.again'
                            : 'cards.result.back',
                    )}
                </Link>
            </Button>
        </div>
    );
}
