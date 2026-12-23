'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

const UUID = /^[0-9a-f-]{36}$/;

/*
 * The İYS requirement and company exemptions (docs/IYS.md): every change
 * needs a reason and is recorded in the platform audit log.
 */

/** Turns the İYS requirement on or off for every company not exempt. */
export async function setIysRequirementAction(
    required: boolean,
    reason: string,
): Promise<ActionResult<Schemas['PlatformIysSettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformIysSettings']>('/platform/iys', {
                    method: 'PUT',
                    body: { required, reason },
                })
            ).data,
        t('platform.iys.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return res;
}

/** Exempts a company from the requirement, or removes its exemption. */
export async function setIysExemptionAction(
    tenantId: string,
    exempt: boolean,
    reason: string,
): Promise<ActionResult<Schemas['PlatformTenantIys'] | null>> {
    if (!UUID.test(tenantId)) throw new Error('invalid id');
    const t = await getT();
    const path = `/platform/tenants/${tenantId}/iys-exemption`;
    const res = await runAction(
        async () =>
            exempt
                ? (
                      await papi<Schemas['PlatformTenantIys']>(path, {
                          method: 'PUT',
                          body: { reason },
                      })
                  ).data
                : (await papi<null>(
                      `${path}?${new URLSearchParams({ reason })}`,
                      { method: 'DELETE' },
                  ),
                  null),
        t(exempt ? 'platform.iys.exempted' : 'platform.iys.unexempted'),
    );
    revalidatePath('/platform-admin', 'layout');
    return res;
}
