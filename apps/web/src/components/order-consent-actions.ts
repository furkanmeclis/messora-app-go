'use server';

import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getLocale } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

export type OrderToConfirm = {
    orders: Schemas['BillingOrder'][];
    /** null: the contracts were accepted with this proforma already. */
    contracts: Schemas['BillingContracts'] | null;
};

/**
 * Prices orders without placing them and reads today's contract texts in
 * the member's language.
 */
export async function prepareOrderAction(
    requests: Schemas['BillingOrderPreviewRequest'][],
): Promise<ActionResult<OrderToConfirm>> {
    return runAction(async () => {
        const previews: Schemas['BillingOrderPreview'][] = [];
        for (const body of requests) {
            const r = await api<Schemas['BillingOrderPreview']>(
                '/billing/order-preview',
                { method: 'POST', body },
            );
            previews.push(r.data);
        }
        const contracts = previews.some((p) => p.consent_required)
            ? (
                  await api<Schemas['BillingContracts']>(
                      `/billing/contracts?language=${await getLocale()}`,
                  )
              ).data
            : null;
        return { orders: previews.map((p) => p.order), contracts };
    });
}
