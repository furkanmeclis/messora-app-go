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
 * shown (its version and language are recorded with the acceptance); the
 * items are created in contentLanguage.
 */
export async function installExtensionAction(
    key: string,
    name: string,
    privacyVersion: number,
    lang: Locale,
    contentLanguage: Locale,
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
                            content_language: contentLanguage,
                        },
                    },
                )
            ).data,
        t('market.install.done', { name }),
    );
    revalidatePath('/market', 'layout');
    return res;
}

/**
 * Removes an extension; the answer lists what was removed and kept.
 * deleteMeta also deletes the pack's templates at Meta (irreversible).
 */
export async function uninstallExtensionAction(
    key: string,
    name: string,
    deleteMeta = false,
): Promise<ActionResult<Schemas['UninstallExtensionResult']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['UninstallExtensionResult']>(
                    `/extensions/${key}/installation${deleteMeta ? '?delete_meta_templates=true' : ''}`,
                    { method: 'DELETE' },
                )
            ).data,
        t('market.uninstall.done', { name }),
    );
    revalidatePath('/market', 'layout');
    return res;
}

const ITEM_KEY = /^[a-z][a-z0-9_]{1,39}$/;

/**
 * Puts automations and template drafts back as installing created them
 * (none named: every deleted or edited one).
 */
export async function restoreExtensionItemsAction(
    key: string,
    items?: Schemas['RestoreExtensionItemsRequest']['items'],
): Promise<ActionResult<Schemas['InstalledExtension']>> {
    check(key);
    for (const it of items ?? []) {
        if (!ITEM_KEY.test(it.key)) throw new Error('invalid item key');
    }
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['InstalledExtension']>(
                    `/extensions/${key}/installation/restore`,
                    { method: 'POST', body: items ? { items } : {} },
                )
            ).data,
        t('market.restore.done'),
    );
    revalidatePath('/market', 'layout');
    return res;
}

const ID = /^[0-9a-f-]{36}$/;

function checkConnection(key: string, id: string) {
    check(key);
    if (!ID.test(id)) throw new Error('invalid connection id');
}

/**
 * Connects an account (a store) of an installed integration: api_key
 * with the fields, or oauth2 with the fields the authorization needs (the
 * answer's authorize_url is where the member approves it).
 */
export async function createConnectionAction(
    key: string,
    body: Schemas['CreateExtensionConnectionRequest'],
): Promise<ActionResult<Schemas['ExtensionConnection']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ExtensionConnection']>(
                    `/extensions/${key}/connections`,
                    { method: 'POST', body },
                )
            ).data,
        body.method === 'api_key' ? t('market.connections.created') : undefined,
    );
    revalidatePath(`/market/${key}`);
    return res;
}

/** One connection (the panel polls it while it connects). */
export async function getConnectionAction(
    key: string,
    id: string,
): Promise<ActionResult<Schemas['ExtensionConnection']>> {
    checkConnection(key, id);
    return runAction(
        async () =>
            (
                await api<Schemas['ExtensionConnection']>(
                    `/extensions/${key}/connections/${id}`,
                )
            ).data,
    );
}

export async function renameConnectionAction(
    key: string,
    id: string,
    name: string,
): Promise<ActionResult<Schemas['ExtensionConnection']>> {
    checkConnection(key, id);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ExtensionConnection']>(
                    `/extensions/${key}/connections/${id}`,
                    { method: 'PATCH', body: { name } },
                )
            ).data,
        t('market.connections.renamed'),
    );
    revalidatePath(`/market/${key}`);
    return res;
}

/** Queues a check of the connection (it reconnects a failing one). */
export async function checkConnectionAction(
    key: string,
    id: string,
): Promise<ActionResult<Schemas['ExtensionConnection']>> {
    checkConnection(key, id);
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Schemas['ExtensionConnection']>(
                    `/extensions/${key}/connections/${id}/check`,
                    { method: 'POST' },
                )
            ).data,
        t('market.connections.checking'),
    );
}

/** Removes a connection: its webhooks are deregistered, then it is deleted. */
export async function deleteConnectionAction(
    key: string,
    id: string,
): Promise<ActionResult<Schemas['ExtensionConnection']>> {
    checkConnection(key, id);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ExtensionConnection']>(
                    `/extensions/${key}/connections/${id}`,
                    { method: 'DELETE' },
                )
            ).data,
        t('market.connections.removed'),
    );
    revalidatePath(`/market/${key}`);
    return res;
}
