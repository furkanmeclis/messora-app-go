'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

/* The referral programme in the platform admin panel: the review queue's
 * decisions, rewards, companies' codes and the programme's settings. */

async function call<T>(
    path: string,
    method: 'POST' | 'PUT',
    body: unknown,
    ok: Parameters<Awaited<ReturnType<typeof getT>>>[0],
): Promise<ActionResult<T>> {
    const t = await getT();
    const r = await runAction(
        async () => (await papi<T>(path, { method, body })).data,
        t(ok),
    );
    revalidatePath('/platform-admin/referrals');
    return r;
}

export async function decideReferralAction(
    id: string,
    decision: 'approve' | 'reject' | 'revoke',
    reason: string,
): Promise<ActionResult<Schemas['PlatformReferral']>> {
    const text = reason.trim();
    const ok = {
        approve: 'referrals.admin.actions.approved',
        reject: 'referrals.admin.actions.rejected',
        revoke: 'referrals.admin.actions.revoked',
    } as const;
    return call(
        `/platform/referrals/${encodeURIComponent(id)}/${decision}`,
        'POST',
        decision === 'approve'
            ? text
                ? { reason: text }
                : {}
            : { reason: text },
        ok[decision],
    );
}

export async function revokeReferralRewardAction(
    id: string,
    reason: string,
): Promise<ActionResult<Schemas['PlatformReferralReward']>> {
    return call(
        `/platform/referrals/rewards/${encodeURIComponent(id)}/revoke`,
        'POST',
        { reason: reason.trim() },
        'referrals.admin.rewards.revoked',
    );
}

export async function setReferralCodeAction(
    tenantId: string,
    active: boolean,
    reason: string,
): Promise<ActionResult<Schemas['PlatformReferralCode']>> {
    return call(
        `/platform/referrals/codes/${encodeURIComponent(tenantId)}`,
        'PUT',
        active ? { active } : { active, reason: reason.trim() },
        'referrals.admin.codes.saved',
    );
}

export async function saveReferralSettingsAction(
    body: Schemas['ReferralSettings'],
): Promise<ActionResult<Schemas['ReferralSettings']>> {
    return call(
        '/platform/referrals/settings',
        'PUT',
        body,
        'referrals.admin.settings.saved',
    );
}
