'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

const KEY = /^[a-z0-9][a-z0-9-]{1,39}$/;
const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$/;

const done = () => revalidatePath('/platform-admin/extensions');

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
