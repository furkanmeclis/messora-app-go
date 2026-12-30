'use server';

import { revalidatePath } from 'next/cache';
import { getLocale, getT } from '@/i18n/server';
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
    // The panel's menus list the installed extensions' pages.
    revalidatePath('/', 'layout');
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
    // The panel's menus list the installed extensions' pages.
    revalidatePath('/', 'layout');
    return res;
}

/** What installing or removing several extensions did: the ones done, and
 * the refusal that stopped the rest after some were done. */
export type SeveralOutcome = {
    done: string[];
    failed?: { key: string; message: string };
};

/** Runs one call per key, in order; the first refusal stops the rest. A
 * refusal of the first one fails the action, a later one is in failed. */
async function several(
    keys: string[],
    call: (key: string) => Promise<unknown>,
): Promise<ActionResult<SeveralOutcome>> {
    keys.forEach(check);
    const res = await runAction(async () => {
        const out: SeveralOutcome = { done: [] };
        for (const key of keys) {
            try {
                await call(key);
            } catch (err) {
                if (out.done.length === 0) throw err;
                const f = await runAction<never>(() => Promise.reject(err));
                if (!f.ok) out.failed = { key, message: f.message };
                break;
            }
            out.done.push(key);
        }
        return out;
    });
    // The panel's menus list the installed extensions' pages.
    revalidatePath('/', 'layout');
    return res;
}

/**
 * Installs the chosen parts of a package, in order (a requirement before
 * what needs it), after the member accepted each one's privacy declaration
 * shown: every part records its own acceptance.
 */
export async function installPartsAction(
    parts: { key: string; privacyVersion: number }[],
    lang: Locale,
): Promise<ActionResult<SeveralOutcome>> {
    const versions = new Map(parts.map((p) => [p.key, p.privacyVersion]));
    return several(
        parts.map((p) => p.key),
        (key) =>
            api(`/extensions/${key}/installation`, {
                method: 'POST',
                body: {
                    accept_privacy: true,
                    privacy_version: versions.get(key),
                    lang,
                },
            }),
    );
}

/** Removes the installed parts of a package, in the order given (what
 * needs another one before it). Meta templates are never deleted. */
export async function uninstallPartsAction(
    keys: string[],
): Promise<ActionResult<SeveralOutcome>> {
    return several(keys, (key) =>
        api(`/extensions/${key}/installation`, { method: 'DELETE' }),
    );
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

/** What a purchase of several extensions did: the ones bought (in order),
 * and the refusal that stopped the rest after some were bought. */
export type PurchaseOutcome = {
    bought: string[];
    proformas: number;
    pending: number;
    /** The extension refused after others were bought, and why. */
    failed?: { key: string; code: string; message: string };
};

/**
 * Buys the checked extensions of a package one by one, in order (a
 * requirement before what needs it); the first refusal stops the rest.
 * Each one is a proforma to pay, or a line of the next plan proforma
 * during Messora's trial. A refusal of the first one fails the action; a
 * refusal after some were bought answers what was bought and the refusal
 * (failed), so both are shown.
 */
export async function purchaseExtensionsAction(
    keys: string[],
    consent: { consent?: Schemas['ContractConsent'] },
): Promise<ActionResult<PurchaseOutcome>> {
    keys.forEach(check);
    const t = await getT();
    const res = await runAction(async () => {
        const out: PurchaseOutcome = { bought: [], proformas: 0, pending: 0 };
        for (const key of keys) {
            let r: Schemas['ExtensionPurchaseResult'];
            try {
                r = (
                    await api<Schemas['ExtensionPurchaseResult']>(
                        `/extensions/${key}/purchase`,
                        { method: 'POST', body: consent },
                    )
                ).data;
            } catch (err) {
                if (out.bought.length === 0) throw err;
                // The refusal as the member reads it (runAction's message).
                const f = await runAction<never>(() => Promise.reject(err));
                if (!f.ok) {
                    out.failed = { key, code: f.code, message: f.message };
                }
                break;
            }
            out.bought.push(key);
            if (r.effect === 'pending') out.pending++;
            else out.proformas++;
        }
        return out;
    }, t('market.offer.bought'));
    revalidatePath('/market', 'layout');
    revalidatePath('/settings/plan');
    return res;
}

/** Starts the free trial of an extension (once per company). */
export async function startExtensionTrialAction(
    key: string,
): Promise<ActionResult<Schemas['ExtensionTrial']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ExtensionTrial']>(
                    `/extensions/${key}/trial`,
                    { method: 'POST' },
                )
            ).data,
        t('market.offer.trialStarted'),
    );
    revalidatePath('/market', 'layout');
    revalidatePath('/settings/plan');
    return res;
}

/** Stops a bought subscription at the period's end (cancel) or undoes
 * that (resume). */
export async function setExtensionCancelAction(
    key: string,
    cancel: boolean,
): Promise<ActionResult<Schemas['ExtensionSubscription']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ExtensionSubscription']>(
                    `/extensions/${key}/cancel`,
                    { method: cancel ? 'POST' : 'DELETE' },
                )
            ).data,
        t(cancel ? 'market.offer.cancelled' : 'market.offer.resumed'),
    );
    revalidatePath('/market', 'layout');
    revalidatePath('/settings/plan');
    return res;
}

/** Changes settings of an installed extension (null: the default again). */
export async function updateExtensionSettingsAction(
    key: string,
    values: Record<string, unknown>,
): Promise<ActionResult<Schemas['ExtensionSettings']>> {
    check(key);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ExtensionSettings']>(
                    `/extensions/${key}/settings`,
                    { method: 'PATCH', body: { values } },
                )
            ).data,
        t('market.manage.settings.saved'),
    );
    revalidatePath(`/market/${key}`);
    return res;
}

/** Chooses the member a person of the third party is. */
export async function matchPersonAction(
    key: string,
    body: Schemas['UpdateExtensionPersonRequest'],
): Promise<ActionResult<Schemas['ExtensionPeople']>> {
    check(key);
    const [t, lang] = await Promise.all([getT(), getLocale()]);
    return runAction(
        async () =>
            (
                await api<Schemas['ExtensionPeople']>(
                    `/extensions/${key}/people?lang=${lang}`,
                    { method: 'PATCH', body },
                )
            ).data,
        t('market.manage.people.saved'),
    );
}

/** A page of the extension's log. */
export async function extensionLogAction(
    key: string,
    filter: { status?: string; direction?: string; before?: string },
): Promise<ActionResult<Schemas['ExtensionLog']>> {
    check(key);
    const q = new URLSearchParams({ lang: await getLocale() });
    for (const [k, v] of Object.entries(filter)) if (v) q.set(k, v);
    return runAction(
        async () =>
            (await api<Schemas['ExtensionLog']>(`/extensions/${key}/log?${q}`))
                .data,
    );
}

/** Has a failed entry of the log done again. */
export async function retryLogEntryAction(
    key: string,
    id: string,
): Promise<ActionResult<null>> {
    checkConnection(key, id);
    const t = await getT();
    return runAction(async () => {
        await api(`/extensions/${key}/log/${id}/retry`, { method: 'POST' });
        return null;
    }, t('market.manage.log.retried'));
}

/** Changes which numbers a ClickFix connection has and who answers there. */
export async function updateClickfixAction(
    id: string,
    numbers: Schemas['ClickfixNumberChoice'][],
): Promise<ActionResult<null>> {
    const t = await getT();
    return runAction(async () => {
        await api<Schemas['ClickfixConnection']>(
            `/clickfix/connections/${encodeURIComponent(id)}`,
            { method: 'PATCH', body: { numbers } },
        );
        return null;
    }, t('clickfix.panel.saved'));
}

/** Ends a ClickFix connection. */
export async function disconnectClickfixAction(
    id: string,
): Promise<ActionResult<null>> {
    const t = await getT();
    return runAction(async () => {
        await api(`/clickfix/connections/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
        return null;
    }, t('clickfix.panel.disconnected'));
}
