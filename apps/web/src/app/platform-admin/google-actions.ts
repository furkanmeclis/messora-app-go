'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import { rangeQuery, type GoogleService } from '@/lib/google';
import type { ActionResult, Schemas } from '@/lib/types';

const done = () => revalidatePath('/platform-admin', 'layout');

/** Google's answers may take a while; the API itself stops at a minute. */
const SLOW = 65_000;

/** Saves the connection; the service account's key is write-only. */
export async function updateGoogleSettingsAction(
    body: Schemas['UpdatePlatformGoogleSettingsRequest'],
): Promise<ActionResult<Schemas['PlatformGoogleSettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformGoogleSettings']>(
                    '/platform/google/settings',
                    { method: 'PATCH', body },
                )
            ).data,
        t('google.settings.saved'),
    );
    done();
    return res;
}

export async function testGoogleAction(
    service: GoogleService,
): Promise<ActionResult<Schemas['PlatformGoogleTest']>> {
    const res = await runAction(async () => {
        const { data } = await papi<Schemas['PlatformGoogleTest']>(
            '/platform/google/test',
            { method: 'POST', body: { service }, timeoutMs: SLOW },
        );
        return data;
    });
    // The outcome is stored; the settings page shows it.
    done();
    return res;
}

/** Reads a page's sources from Google again (not from the cache). */
export async function refreshGoogleAction(
    page: 'analytics' | 'search' | 'tags',
    sp: { from?: string; to?: string; workspace?: string },
): Promise<ActionResult> {
    const range = rangeQuery(sp);
    const more = (path: string) =>
        `${path}${path.includes('?') ? '&' : '?'}refresh=true`;
    const paths = {
        analytics: [`/analytics${range}`],
        search: [`/search${range}`, '/sitemaps'],
        tags: [
            sp.workspace
                ? `/tags?workspace=${encodeURIComponent(sp.workspace)}`
                : '/tags',
        ],
    }[page];
    const res = await runAction(async () => {
        await Promise.all(
            paths.map((p) =>
                papi(`/platform/google${more(p)}`, { timeoutMs: SLOW }),
            ),
        );
        return undefined;
    });
    done();
    return res;
}

export async function submitSitemapAction(url: string): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await papi('/platform/google/sitemaps', {
            method: 'POST',
            body: { url },
            timeoutMs: SLOW,
        });
        return undefined;
    }, t('google.search.sitemaps.submitted'));
    done();
    return res;
}

export async function refreshIndexAction(): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await papi('/platform/google/index/refresh', { method: 'POST' });
        return undefined;
    }, t('google.search.index.requested'));
    done();
    return res;
}

/** Asks the worker to sync the stored Search Console and Analytics figures. */
export async function syncGoogleAction(): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await papi('/platform/google/sync', { method: 'POST' });
        return undefined;
    }, t('google.common.syncRequested'));
    done();
    return res;
}

export async function inspectUrlAction(url: string): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await papi('/platform/google/index/inspect', {
            method: 'POST',
            body: { url },
            timeoutMs: SLOW,
        });
        return undefined;
    }, t('google.search.index.inspected'));
    done();
    return res;
}

export async function createTagAction(
    body: Schemas['CreatePlatformGoogleTagRequest'],
): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await papi('/platform/google/tags', {
            method: 'POST',
            body,
            timeoutMs: SLOW,
        });
        return undefined;
    }, t('google.tags.add.added'));
    done();
    return res;
}

export async function publishTagsAction(
    body: Schemas['PublishPlatformGoogleTagsRequest'],
): Promise<ActionResult<Schemas['PlatformGoogleTagsPublished']>> {
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformGoogleTagsPublished']>(
                    '/platform/google/tags/publish',
                    { method: 'POST', body, timeoutMs: SLOW },
                )
            ).data,
    );
    done();
    return res;
}
