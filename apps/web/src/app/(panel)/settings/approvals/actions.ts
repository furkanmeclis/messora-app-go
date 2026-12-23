'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { api } from '@/lib/server/api';
import type { ActionResult, Schemas } from '@/lib/types';

/** Approves or rejects a request. */
export async function decideApprovalAction(
    id: string,
    approve: boolean,
    reason: string,
): Promise<ActionResult<Schemas['ApprovalRequest']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['ApprovalRequest']>(
                    `/approvals/${id}/decision`,
                    {
                        method: 'POST',
                        body: { approve, ...(reason ? { reason } : {}) },
                    },
                )
            ).data,
        t(approve ? 'approvals.approved' : 'approvals.rejected'),
    );
    revalidatePath('/settings/approvals');
    return r;
}

/** Lets a person or a role create templates without approval. */
export async function addApprovalPolicyAction(
    body: Schemas['ApprovalPolicyInput'],
): Promise<ActionResult<Schemas['ApprovalPolicy']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['ApprovalPolicy']>('/approval-policies', {
                    method: 'POST',
                    body,
                })
            ).data,
        t('common.saved'),
    );
    revalidatePath('/settings/approvals');
    return r;
}

/** Removes an always-allow. */
export async function deleteApprovalPolicyAction(
    id: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            api(`/approval-policies/${id}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('common.saved'),
    );
    revalidatePath('/settings/approvals');
    return r;
}
