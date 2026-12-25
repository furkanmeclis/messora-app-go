'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { TemplateChange } from '@/lib/partner-panel';
import type { ActionResult, Schemas } from '@/lib/types';
import { getT } from '@/i18n/server';

/** The provider panel's actions (docs/PARTNERS.md "Panel"). The API checks
 * the partner feature and partner.read / partner.manage on every call. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(id: string) {
    if (!UUID.test(id)) throw new Error('invalid id');
}

function customerPaths(id?: string) {
    revalidatePath('/partner/customers');
    if (id) revalidatePath(`/partner/customers/${id}`);
}

/** The next chunk of the customer list (a usage report's customers). */
export async function loadCustomersPage(
    query: string,
    cursor: string,
): Promise<
    ActionResult<{ items: Schemas['PartnerUsageCustomer'][]; next?: string }>
> {
    return runAction(async () => {
        const q = new URLSearchParams(query);
        q.set('cursor', cursor);
        const r = await api<Schemas['PartnerUsage']>(`/partner/usage?${q}`);
        return { items: r.data.customers, next: r.nextCursor };
    });
}

export async function createCustomerAction(
    body: Schemas['PartnerCustomerCreate'],
): Promise<ActionResult<Schemas['PartnerCustomer']>> {
    const t = await getT();
    let existed = false;
    const res = await runAction(async () => {
        const r = await api<Schemas['PartnerCustomer']>('/partner/customers', {
            method: 'POST',
            body,
        });
        // 200: the external id was taken, the answer is that customer.
        existed = r.status === 200;
        return r.data;
    });
    customerPaths();
    if (!res.ok) return res;
    return {
        ...res,
        message: t(
            existed
                ? 'provider.customers.create.exists'
                : 'provider.customers.create.done',
        ),
    };
}

export async function updateCustomerAction(
    id: string,
    patch: Schemas['PartnerCustomerUpdate'],
    message: 'saved' | 'suspended' | 'reactivated' = 'saved',
): Promise<ActionResult<Schemas['PartnerCustomer']>> {
    check(id);
    const t = await getT();
    const text =
        message === 'saved'
            ? t('provider.detail.profile.saved')
            : t(`provider.detail.status.${message}`);
    const res = await runAction(
        async () =>
            (
                await api<Schemas['PartnerCustomer']>(
                    `/partner/customers/${id}`,
                    {
                        method: 'PATCH',
                        body: patch,
                    },
                )
            ).data,
        text,
    );
    customerPaths(id);
    return res;
}

export async function grantCreditsAction(
    id: string,
    body: Schemas['PartnerCreditGrant'],
    idempotencyKey: string,
): Promise<ActionResult<Schemas['PartnerCreditGrantResult']>> {
    check(id);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['PartnerCreditGrantResult']>(
                    `/partner/customers/${id}/credits`,
                    { method: 'POST', body, idempotencyKey },
                )
            ).data,
        t('provider.detail.grant.done', { count: body.amount }),
    );
    customerPaths(id);
    return res;
}

export async function adjustCreditsAction(
    id: string,
    body: Schemas['PartnerCreditAdjustment'],
    idempotencyKey: string,
): Promise<ActionResult<Schemas['PartnerCreditAdjustmentResult']>> {
    check(id);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['PartnerCreditAdjustmentResult']>(
                    `/partner/customers/${id}/credits/adjustments`,
                    { method: 'POST', body, idempotencyKey },
                )
            ).data,
        t('provider.detail.adjust.done'),
    );
    customerPaths(id);
    return res;
}

/** The next chunk of a customer's ledger entries. */
export async function loadEntriesPage(
    id: string,
    cursor: string,
): Promise<
    ActionResult<{ items: Schemas['PartnerCreditEntry'][]; next?: string }>
> {
    check(id);
    return runAction(async () => {
        const q = new URLSearchParams({ cursor, limit: '50' });
        const r = await api<Schemas['PartnerCreditStatement']>(
            `/partner/customers/${id}/credits?${q}`,
        );
        return { items: r.data.entries, next: r.nextCursor };
    });
}

/** The next chunk of a customer's sends. */
export async function loadSendsPage(
    id: string,
    cursor: string,
): Promise<
    ActionResult<{ items: Schemas['PartnerMessage'][]; next?: string }>
> {
    check(id);
    return runAction(async () => {
        const q = new URLSearchParams({ customer_id: id, cursor, limit: '50' });
        const r = await api<Schemas['PartnerMessage'][]>(
            `/partner/messages?${q}`,
        );
        return { items: r.data, next: r.nextCursor };
    });
}

export async function removeOptOutAction(
    phone: string,
    customerId: string | null,
    page: string,
): Promise<ActionResult> {
    if (customerId) check(customerId);
    const t = await getT();
    const q = new URLSearchParams({ phone });
    if (customerId) q.set('customer_id', customerId);
    const res = await runAction(
        () =>
            api(`/partner/opt-outs?${q}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('provider.detail.optOuts.removed'),
    );
    if (UUID.test(page)) customerPaths(page);
    return res;
}

const TEMPLATE = /^[a-z0-9_]{1,512}$/;

export async function saveTemplateAction(
    name: string,
    change: TemplateChange,
): Promise<ActionResult> {
    if (!TEMPLATE.test(name)) throw new Error('invalid template');
    const t = await getT();
    const res = await runAction(async () => {
        if (change.credits !== undefined) {
            await api(`/partner/templates/${name}/cost`, {
                method: 'PUT',
                body: {
                    credits: change.credits,
                    ...(change.language ? { language: change.language } : {}),
                },
            });
        }
        if (change.variable !== undefined) {
            await api(`/partner/templates/${name}/company-name`, {
                method: 'PUT',
                body: { variable: change.variable },
            });
        }
        return undefined;
    }, t('provider.settings.tariff.saved'));
    revalidatePath('/partner/settings');
    return res;
}

export async function saveThresholdAction(
    creditLow: number | null,
    failed: number | null,
): Promise<ActionResult<Schemas['PartnerSettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['PartnerSettings']>('/partner/settings', {
                    method: 'PATCH',
                    body: {
                        credit_low_threshold: creditLow,
                        // 0 switches the warning off.
                        failed_alert_threshold: failed ?? 0,
                    },
                })
            ).data,
        t('provider.settings.threshold.saved'),
    );
    revalidatePath('/partner/settings');
    return res;
}
