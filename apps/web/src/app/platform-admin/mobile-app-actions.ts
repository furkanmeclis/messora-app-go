'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * The mobile app pages of the platform admin panel: the versions the app
 * must have (forced update), its error reports and the source maps that
 * symbolicate them.
 */

function refresh(path: string) {
    revalidatePath('/platform-admin/mobile' + path);
}

export async function updateMobileVersionsAction(
    body: Schemas['PlatformMobileVersionsInput'],
): Promise<ActionResult<Schemas['PlatformMobileVersions']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformMobileVersions']>(
                    '/platform/mobile-app/versions',
                    { method: 'PUT', body },
                )
            ).data,
        t('mobileApp.versions.saved'),
    );
    refresh('/versions');
    return r;
}

/** How many active devices a new minimum version would force to update. */
export async function mobileVersionImpactAction(
    platform: Schemas['MobilePlatform'],
    minimum: string,
): Promise<ActionResult<Schemas['PlatformMobileVersionImpact']>> {
    const p = new URLSearchParams({ platform, minimum_version: minimum });
    return runAction(
        async () =>
            (
                await papi<Schemas['PlatformMobileVersionImpact']>(
                    `/platform/mobile-app/versions/impact?${p}`,
                )
            ).data,
    );
}

export async function updateMobileIssueAction(
    id: string,
    status: Schemas['ErrorGroupStatus'],
): Promise<ActionResult<Schemas['MobileErrorIssueDetail']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['MobileErrorIssueDetail']>(
                    `/platform/mobile-app/errors/${encodeURIComponent(id)}`,
                    { method: 'PATCH', body: { status } },
                )
            ).data,
        t('mobileApp.errors.saved'),
    );
    refresh('/errors');
    return r;
}

export async function rotateSourceMapTokenAction(): Promise<
    ActionResult<Schemas['MobileSourceMapNewToken']>
> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['MobileSourceMapNewToken']>(
                    '/platform/mobile-app/source-map-token',
                    { method: 'POST' },
                )
            ).data,
        t('mobileApp.sourceMaps.rotated'),
    );
    refresh('/source-maps');
    return r;
}
