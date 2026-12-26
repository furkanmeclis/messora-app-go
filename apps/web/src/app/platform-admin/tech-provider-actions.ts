'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getLocale, getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Messora as Meta Tech Provider: the platform admin's
 * settings. Secrets are write-only; the API answers whether each is set.
 */

type Config = Schemas['PlatformTechProvider'];

export async function updateTechProviderAction(
    body: Schemas['UpdatePlatformTechProviderRequest'],
): Promise<ActionResult<Config>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Config>('/platform/meta/tech-provider', {
                    method: 'PATCH',
                    body,
                })
            ).data,
        t('platform.techProvider.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}

export async function testTechProviderAction(): Promise<
    ActionResult<Schemas['PlatformTechProviderTest']>
> {
    return runAction(
        async () =>
            (
                await papi<Schemas['PlatformTechProviderTest']>(
                    '/platform/meta/tech-provider/test',
                    { method: 'POST', timeoutMs: 60_000 },
                )
            ).data,
    );
}

const DIGITS = /^[0-9]{1,32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The WhatsApp accounts Messora's system user reaches; only wabaId when given. */
export async function ownAccountsAction(
    wabaId?: string,
): Promise<ActionResult<Schemas['PlatformOwnWhatsAppAccounts']>> {
    if (wabaId && !DIGITS.test(wabaId)) throw new Error('invalid id');
    return runAction(
        async () =>
            (
                await papi<Schemas['PlatformOwnWhatsAppAccounts']>(
                    `/platform/meta/tech-provider/accounts${wabaId ? `?waba_id=${wabaId}` : ''}`,
                    { timeoutMs: 60_000 },
                )
            ).data,
    );
}

/** Connects a number of Messora's own business to a company. */
export async function connectOwnNumberAction(
    tenantId: string,
    body: Schemas['ConnectPlatformOwnNumberRequest'],
): Promise<ActionResult<Schemas['TechProviderOnboarding']>> {
    if (!UUID.test(tenantId)) throw new Error('invalid id');
    const locale = await getLocale();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['TechProviderOnboarding']>(
                    `/platform/tenants/${tenantId}/own-business-number`,
                    { method: 'POST', body, locale, timeoutMs: 75_000 },
                )
            ).data,
    );
    revalidatePath(`/platform-admin/tenants/${tenantId}`);
    return r;
}
