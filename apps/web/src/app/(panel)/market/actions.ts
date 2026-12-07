'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import type { Locale } from '@/i18n/config';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

const KEY = /^[a-z0-9][a-z0-9-]{1,39}$/;

function check(key: string) {
    if (!KEY.test(key)) throw new Error('invalid extension key');
}

/**
 * Installs an extension after the member accepted the privacy declaration
 * shown (its version and language are recorded with the acceptance).
 */
export async function installExtensionAction(
    key: string,
    name: string,
    privacyVersion: number,
    lang: Locale,
): Promise<ActionResult<Schemas['InstalledExtension']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['InstalledExtension']>(
                    `/extensions/${key}/installation`,
                    {
                        method: 'POST',
                        body: {
                            accept_privacy: true,
                            privacy_version: privacyVersion,
                            lang,
                        },
                    },
                )
            ).data,
        t('market.install.done', { name }),
    );
    revalidatePath('/market', 'layout');
    return res;
}

/** Removes an extension; the answer lists what was removed and kept. */
export async function uninstallExtensionAction(
    key: string,
    name: string,
): Promise<ActionResult<Schemas['UninstallExtensionResult']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['UninstallExtensionResult']>(
                    `/extensions/${key}/installation`,
                    { method: 'DELETE' },
                )
            ).data,
        t('market.uninstall.done', { name }),
    );
    revalidatePath('/market', 'layout');
    return res;
}
