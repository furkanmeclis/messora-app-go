'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

const KEY = /^[a-z0-9][a-z0-9-]{1,39}$/;
const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$/;

const done = () => revalidatePath('/platform-admin/extensions', 'layout');

/** Features an extension or changes who sees it. */
export async function updateExtensionAction(
    key: string,
    body: Schemas['UpdatePlatformExtensionRequest'],
): Promise<ActionResult<Schemas['PlatformExtension']>> {
    if (!KEY.test(key)) throw new Error('invalid extension key');
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformExtension']>(
                    `/platform/extensions/${key}`,
                    { method: 'PATCH', body },
                )
            ).data,
        t('market.admin.saved'),
    );
    done();
    return res;
}

/** Puts a version live, back to draft, or disables it. */
export async function setExtensionStateAction(
    key: string,
    version: string,
    state: Schemas['ExtensionVersionState'],
): Promise<ActionResult<Schemas['PlatformExtension']>> {
    if (!KEY.test(key) || !VERSION.test(version)) {
        throw new Error('invalid extension version');
    }
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformExtension']>(
                    `/platform/extensions/${key}/versions/${version}/state`,
                    { method: 'PUT', body: { state } },
                )
            ).data,
        t('market.admin.stateSaved'),
    );
    done();
    return res;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gives one company an extension (a right of source admin). */
export async function grantExtensionRightAction(
    tenantId: string,
    body: Schemas['GrantExtensionRightRequest'],
): Promise<ActionResult<Schemas['PlatformExtensionRight']>> {
    if (!UUID.test(tenantId)) throw new Error('invalid company id');
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformExtensionRight']>(
                    `/platform/tenants/${tenantId}/extension-rights`,
                    { method: 'POST', body },
                )
            ).data,
        t('market.admin.grants.granted'),
    );
    revalidatePath(`/platform-admin/tenants/${tenantId}`);
    return res;
}

/** Ends a right the admin gave a company. */
export async function revokeExtensionRightAction(
    tenantId: string,
    rightId: string,
    reason: string,
): Promise<ActionResult<Schemas['PlatformExtensionRight']>> {
    if (!UUID.test(tenantId) || !UUID.test(rightId)) {
        throw new Error('invalid id');
    }
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformExtensionRight']>(
                    `/platform/tenants/${tenantId}/extension-rights/${rightId}`,
                    { method: 'DELETE', body: { reason } },
                )
            ).data,
        t('market.admin.grants.revoked'),
    );
    revalidatePath(`/platform-admin/tenants/${tenantId}`);
    return res;
}
