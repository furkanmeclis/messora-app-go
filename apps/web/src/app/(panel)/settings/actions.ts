'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import { invalidateAppearance } from '@/lib/server/appearance';
import type {
    ActionResult,
    Schemas,
    Settings,
    SmtpSettings,
} from '@/lib/types';

type Patch = Schemas['UpdateSettingsRequest'];

/** Changes workspace settings (only the fields given). */
export async function saveSettingsAction(
    patch: Patch,
    successKey:
        'settings.general.saved' | 'common.saved' = 'settings.general.saved',
    /** The values the form was opened with, by the patch's names. */
    seen?: Partial<Record<keyof Settings, unknown>>,
): Promise<ActionResult<Settings>> {
    const t = await getT();
    // Never over a newer value from another tab or person.
    if (seen) {
        const now = await runAction(
            async () => (await api<Settings>('/settings')).data,
        );
        if (!now.ok) return now;
        const plain = (v: unknown) =>
            JSON.stringify(Array.isArray(v) ? [...v].sort() : (v ?? null));
        const moved = (Object.keys(patch) as (keyof Settings)[]).some(
            (k) =>
                k in seen &&
                plain(now.data[k]) !== plain(seen[k]) &&
                // Sent twice after a lost answer: already as wanted.
                plain(now.data[k]) !== plain((patch as typeof seen)[k]),
        );
        if (moved)
            return {
                ok: false,
                code: 'CHANGED_ELSEWHERE',
                message: t('settings.changedElsewhere'),
            };
    }
    const res = await runAction(
        async () =>
            (await api<Settings>('/settings', { method: 'PATCH', body: patch }))
                .data,
        t(successKey),
    );
    invalidateAppearance();
    revalidatePath('/', 'layout');
    return res;
}

/** Marks wizard steps as done (merged with the stored ones). */
export async function completeSetupStepAction(
    step: Schemas['SetupStep'],
    done: Schemas['SetupStep'][],
    finish = false,
    extra: Patch = {},
): Promise<ActionResult<Settings>> {
    const steps = Array.from(new Set([...done, step]));
    const res = await runAction(
        async () =>
            (
                await api<Settings>('/settings', {
                    method: 'PATCH',
                    body: {
                        ...extra,
                        setup_steps: steps,
                        ...(finish ? { setup_completed: true } : {}),
                    },
                })
            ).data,
    );
    invalidateAppearance();
    revalidatePath('/', 'layout');
    return res;
}

export async function removeLogoAction(): Promise<ActionResult<Settings>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (await api<Settings>('/settings/logo', { method: 'DELETE' })).data,
        t('settings.logo.removed'),
    );
    invalidateAppearance();
    revalidatePath('/', 'layout');
    return res;
}

export async function saveSmtpAction(
    input: Schemas['SmtpSettingsInput'],
): Promise<ActionResult<SmtpSettings>> {
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<SmtpSettings>('/settings/smtp', {
                    method: 'PUT',
                    body: input,
                })
            ).data,
        t('settings.email.saved'),
    );
}

/** Changes the reply-to address of the workspace's e-mails. */
export async function saveEmailSettingsAction(
    replyTo: string | null,
): Promise<ActionResult<Schemas['EmailSettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['EmailSettings']>('/settings/email', {
                    method: 'PATCH',
                    body: { reply_to: replyTo },
                })
            ).data,
        t('plans.email.saved'),
    );
    if (res.ok) revalidatePath('/settings/email');
    return res;
}

export async function testSmtpAction(
    to: string,
    config?: Schemas['SmtpSettingsInput'],
): Promise<ActionResult> {
    const t = await getT();
    return runAction(
        () =>
            api('/settings/smtp/test', {
                method: 'POST',
                body: config ? { to, config } : { to },
            }).then(() => undefined),
        t('settings.email.testSent', { to }),
    );
}

/** Replaces the consent settings (policy, keywords, confirmations). */
export async function saveConsentSettingsAction(
    input: Schemas['ConsentSettings'],
): Promise<ActionResult<Schemas['ConsentSettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ConsentSettings']>('/settings/consent', {
                    method: 'PUT',
                    body: input,
                })
            ).data,
        t('consent.settings.saved'),
    );
    if (res.ok) revalidatePath('/settings/consent');
    return res;
}

/** Replaces the defaults for new templates (language, category, footer). */
export async function saveTemplateDefaultsAction(
    input: Schemas['TemplateDefaults'],
): Promise<ActionResult<Schemas['TemplateDefaults']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['TemplateDefaults']>(
                    '/settings/template-defaults',
                    { method: 'PUT', body: input },
                )
            ).data,
        t('templates.defaults.saved'),
    );
    if (res.ok) revalidatePath('/settings/template-defaults');
    return res;
}

/** Replaces the workspace quiet hours (campaign and automation sends wait). */
/** After how long the team hears of a customer who waits. */
export async function saveWaitingAlertsAction(
    input: Schemas['WaitingAlerts'],
): Promise<ActionResult<Schemas['WaitingAlerts']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['WaitingAlerts']>(
                    '/settings/waiting-alerts',
                    {
                        method: 'PUT',
                        body: input,
                    },
                )
            ).data,
        t('common.saved'),
    );
    if (res.ok) revalidatePath('/settings/notifications');
    return res;
}

export async function saveQuietHoursAction(
    input: Schemas['QuietHoursSettings'],
): Promise<ActionResult<Schemas['QuietHours']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['QuietHours']>('/settings/quiet-hours', {
                    method: 'PUT',
                    body: input,
                })
            ).data,
        t('settings.quietHours.saved'),
    );
    if (res.ok) revalidatePath('/settings/quiet-hours');
    return res;
}

/** Replaces the campaign protection settings (spam thresholds, attribution). */
export async function saveCampaignProtectionAction(
    input: Schemas['CampaignProtectionSettings'],
): Promise<ActionResult<Schemas['CampaignProtectionSettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['CampaignProtectionSettings']>(
                    '/settings/campaign-protection',
                    { method: 'PUT', body: input },
                )
            ).data,
        t('analytics.settings.saved'),
    );
    if (res.ok) revalidatePath('/settings/campaign-protection');
    return res;
}

/**
 * What these settings would have done to the latest campaigns, from stored
 * records. Nothing is saved.
 */
export async function previewCampaignProtectionAction(
    input: Schemas['CampaignProtectionSettings'],
): Promise<ActionResult<Schemas['CampaignProtectionPreview']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['CampaignProtectionPreview']>(
                    '/settings/campaign-protection/preview',
                    { method: 'POST', body: input },
                )
            ).data,
    );
}

/** Changes the company's region (refused once billing documents exist). */
export async function updateWorkspaceRegionAction(
    country: string,
): Promise<ActionResult<Schemas['WorkspaceRegion']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['WorkspaceRegion']>('/settings/region', {
                    method: 'PUT',
                    body: { country },
                })
            ).data,
        t('settings.region.saved'),
    );
    if (res.ok) {
        revalidatePath('/settings');
        revalidatePath('/settings/billing');
        revalidatePath('/settings/plan');
    }
    return res;
}
