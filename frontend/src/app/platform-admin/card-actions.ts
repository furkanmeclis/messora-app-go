'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Card payments in the platform admin panel (Phase 18 P1): PayTR settings,
 * the callback log, refunds, the exchange rate and contact tiers.
 */

type Key = Parameters<Awaited<ReturnType<typeof getT>>>[0];

async function call<T>(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH',
    body: unknown,
    okKey?: Key,
): Promise<ActionResult<T>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<T>(path, {
                    method,
                    ...(body === undefined ? {} : { body }),
                })
            ).data,
        okKey ? t(okKey) : undefined,
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}

export async function savePaytrAction(
    body: Schemas['UpdatePaytrSettingsRequest'],
): Promise<ActionResult<Schemas['PaytrSettings']>> {
    return call(
        '/platform/billing/paytr',
        'PUT',
        body,
        'cards.admin.paytr.saved',
    );
}

export async function reprocessCallbackAction(
    id: string,
): Promise<ActionResult<Schemas['PaytrCallback']>> {
    return call(
        `/platform/billing/paytr/callbacks/${encodeURIComponent(id)}/reprocess`,
        'POST',
        undefined,
    );
}

export async function refundCardPaymentAction(
    id: string,
    body: Schemas['CardRefundRequest'],
): Promise<ActionResult<Schemas['CardPayment']>> {
    return call(
        `/platform/billing/card-payments/${encodeURIComponent(id)}/refund`,
        'POST',
        body,
        'cards.admin.payments.refunded_ok',
    );
}

export async function cardPaymentStatusAction(
    id: string,
): Promise<ActionResult<Schemas['CardPaymentInquiry']>> {
    return call(
        `/platform/billing/card-payments/${encodeURIComponent(id)}/status`,
        'GET',
        undefined,
    );
}

export async function saveFXSettingsAction(
    body: Schemas['FXSettings'],
): Promise<ActionResult<Schemas['FXOverview']>> {
    return call(
        '/platform/billing/fx',
        'PUT',
        body,
        'cards.admin.fx.settingsSaved',
    );
}

export async function fetchFXAction(): Promise<
    ActionResult<Schemas['FXOverview']>
> {
    return call(
        '/platform/billing/fx/fetch',
        'POST',
        undefined,
        'cards.admin.fx.fetched',
    );
}

export async function manualFXAction(
    usdTry: string,
): Promise<ActionResult<Schemas['FXOverview']>> {
    return call(
        '/platform/billing/fx/manual',
        'POST',
        { usd_try: usdTry },
        'cards.admin.fx.applied',
    );
}

export async function savePlanTiersAction(
    key: string,
    tiers: Schemas['ContactTierInput'][],
): Promise<ActionResult<Schemas['PlatformPlan']>> {
    return call(
        `/platform/plans/${encodeURIComponent(key)}`,
        'PATCH',
        { contact_tiers: tiers },
        'cards.admin.tiers.saved',
    );
}
