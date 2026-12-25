'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * The workspace's billing: invoice details, plan choice,
 * AI credit packs and message balance top-ups, cancelling a proforma.
 */

function refresh() {
    revalidatePath('/settings/billing');
    revalidatePath('/', 'layout');
}

export async function saveBillingProfileAction(
    body: Schemas['BillingProfileInput'],
): Promise<ActionResult<Schemas['BillingProfile']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['BillingProfile']>('/billing/profile', {
                    method: 'PUT',
                    body,
                })
            ).data,
        t('billing.profile.saved'),
    );
    refresh();
    return r;
}

export async function changeBillingPlanAction(
    body: Schemas['BillingPlanChangeRequest'],
): Promise<ActionResult<Schemas['BillingPlanChangeResult']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['BillingPlanChangeResult']>(
                    '/billing/plan-change',
                    { method: 'POST', body },
                )
            ).data,
    );
    refresh();
    return r;
}

export async function cancelBillingChangeAction(): Promise<
    ActionResult<Schemas['BillingSubscription']>
> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['BillingSubscription']>(
                    '/billing/plan-change',
                    { method: 'DELETE' },
                )
            ).data,
        t('billing.plan.pendingCanceled'),
    );
    refresh();
    return r;
}

/** Ends the subscription at the end of what is paid (or of the trial). */
export async function cancelSubscriptionAction(): Promise<
    ActionResult<Schemas['BillingSubscription']>
> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['BillingSubscription']>(
                    '/billing/cancellation',
                    { method: 'POST' },
                )
            ).data,
        t('billing.end.done'),
    );
    refresh();
    return r;
}

/** Takes the cancellation back while the subscription still runs. */
export async function resumeSubscriptionAction(): Promise<
    ActionResult<Schemas['BillingSubscription']>
> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['BillingSubscription']>(
                    '/billing/cancellation',
                    { method: 'DELETE' },
                )
            ).data,
        t('billing.end.undone'),
    );
    refresh();
    return r;
}

export async function createBillingProformaAction(
    body: Schemas['CreateBillingProformaRequest'],
): Promise<ActionResult<Schemas['Proforma']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['Proforma']>('/billing/proformas', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
    refresh();
    return r;
}

export async function cancelBillingProformaAction(
    id: string,
): Promise<ActionResult<Schemas['Proforma']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['Proforma']>(
                    `/billing/proformas/${encodeURIComponent(id)}/cancel`,
                    { method: 'POST' },
                )
            ).data,
        t('billing.proforma.canceled'),
    );
    refresh();
    return r;
}

/*
 * Card payments (PayTR): the payment page of a proforma,
 * stored cards and automatic renewal.
 */

export async function cardCheckoutAction(
    proformaId: string,
    body: Schemas['CardCheckoutRequest'],
): Promise<ActionResult<Schemas['CardCheckout']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['CardCheckout']>(
                    `/billing/proformas/${encodeURIComponent(proformaId)}/card-checkout`,
                    { method: 'POST', body },
                )
            ).data,
    );
}

export async function setDefaultCardAction(
    id: string,
): Promise<ActionResult<Schemas['SavedCard'][]>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['SavedCard'][]>(
                    `/billing/cards/${encodeURIComponent(id)}/default`,
                    { method: 'PUT' },
                )
            ).data,
        t('cards.saved.defaultSet'),
    );
    refresh();
    return r;
}

export async function deleteCardAction(
    id: string,
): Promise<ActionResult<Schemas['SavedCard'][]>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['SavedCard'][]>(
                    `/billing/cards/${encodeURIComponent(id)}`,
                    { method: 'DELETE' },
                )
            ).data,
        t('cards.saved.deleted'),
    );
    refresh();
    return r;
}

export async function setAutoRenewAction(
    enabled: boolean,
): Promise<ActionResult<Schemas['BillingSubscription']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['BillingSubscription']>(
                    '/billing/auto-renew',
                    { method: 'PUT', body: { enabled } },
                )
            ).data,
        t(enabled ? 'cards.autoRenew.on' : 'cards.autoRenew.off'),
    );
    refresh();
    return r;
}

/*
 * Discount and bonus codes: a discount's quote before the plan choice,
 * redeeming a bonus code (or a discount for the renewals).
 */

export async function previewCodeAction(
    body: Schemas['PromoCodePreviewRequest'],
): Promise<ActionResult<Schemas['PromoCodePreview']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['PromoCodePreview']>(
                    '/billing/codes/preview',
                    { method: 'POST', body },
                )
            ).data,
    );
}

export async function redeemCodeAction(
    code: string,
): Promise<ActionResult<Schemas['PromoRedemption']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['PromoRedemption']>('/billing/codes/redeem', {
                    method: 'POST',
                    body: { code },
                })
            ).data,
    );
    refresh();
    return r;
}
