'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { isLocale } from '@/i18n/config';
import { getT, LOCALE_COOKIE } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { serverConfig } from '@/lib/server/config';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Server actions of the admin panel: the language, runtime
 * settings, Tech Provider onboardings and the list pages' "load more".
 */

function refresh() {
    revalidatePath('/platform-admin', 'layout');
}

/** The admin panel's language (a cookie, like the sign-in screens'). */
export async function setAdminLocaleAction(locale: string): Promise<void> {
    if (!isLocale(locale)) return;
    (await cookies()).set(LOCALE_COOKIE, locale, {
        sameSite: 'lax',
        path: '/',
        secure: serverConfig().secureCookies,
        maxAge: 60 * 60 * 24 * 365,
    });
    refresh();
}

export async function updateRuntimeSettingsAction(
    body: Schemas['UpdatePlatformRuntimeSettingsRequest'],
): Promise<ActionResult<Schemas['PlatformRuntimeSettings']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformRuntimeSettings']>(
                    '/platform/runtime-settings',
                    { method: 'PATCH', body },
                )
            ).data,
        t('admin.settings.saved'),
    );
    refresh();
    return r;
}

/** The onboarding as it is now, e.g. for what closing it would lose. */
export async function readOnboardingAction(
    id: string,
): Promise<ActionResult<Schemas['PlatformOnboarding']>> {
    return runAction(
        async () =>
            (
                await papi<Schemas['PlatformOnboarding']>(
                    `/platform/tech-provider/onboardings/${encodeURIComponent(id)}`,
                )
            ).data,
    );
}

export async function onboardingAction(
    id: string,
    action: 'retry' | 'abandon',
    reason?: string,
): Promise<ActionResult<Schemas['PlatformOnboarding']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformOnboarding']>(
                    `/platform/tech-provider/onboardings/${id}/${action}`,
                    {
                        method: 'POST',
                        body: action === 'abandon' ? { reason } : undefined,
                    },
                )
            ).data,
        t(
            action === 'retry'
                ? 'admin.onboardings.retried'
                : 'admin.onboardings.abandoned',
        ),
    );
    refresh();
    return r;
}

export async function failedJobAction(
    queue: string,
    id: string,
    action: 'retry' | 'delete',
): Promise<ActionResult> {
    const t = await getT();
    const path = `/platform/failed-jobs/${encodeURIComponent(queue)}/${encodeURIComponent(id)}`;
    const r = await runAction(
        async () => {
            await papi(action === 'retry' ? `${path}/retry` : path, {
                method: action === 'retry' ? 'POST' : 'DELETE',
            });
            return undefined;
        },
        t(action === 'retry' ? 'failedJobs.retried' : 'failedJobs.deleted'),
    );
    refresh();
    return r;
}

/** The next chunk of a cursor-paged platform list. */
export async function loadPlatformPageAction<T>(
    path: string,
): Promise<ActionResult<{ rows: T[]; next?: string }>> {
    return runAction(async () => {
        if (!path.startsWith('/platform/')) throw new Error('bad path');
        const r = await papi<T[]>(path);
        return { rows: r.data, next: r.nextCursor };
    });
}

/** Disconnects a workspace's AI client (MCP). */
export async function revokeMcpConnectionAction(
    id: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/mcp/connections/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }).then(() => undefined),
        t('mcp.admin.revoked'),
    );
    refresh();
    return r;
}

/** Disconnects an AI client from the admin MCP gate (any admin's). */
export async function revokeAdminMcpConnectionAction(
    id: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/admin-mcp/connections/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }).then(() => undefined),
        t('mcp.gate.revoked'),
    );
    refresh();
    return r;
}
