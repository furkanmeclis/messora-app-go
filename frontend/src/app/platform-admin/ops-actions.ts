'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Operations of the platform admin panel (Phase 18 P12): the status page's
 * incidents, alert settings and error triage. They run on the admin host
 * with the platform session.
 */

type Incident = Schemas['StatusIncident'];

function refresh(path: string) {
    revalidatePath('/platform-admin' + path);
}

export async function createIncidentAction(
    body: Schemas['CreateStatusIncidentRequest'],
): Promise<ActionResult<Incident>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Incident>('/platform/status/incidents', {
                    method: 'POST',
                    body,
                })
            ).data,
        t('ops.incidents.created'),
    );
    refresh('/status-incidents');
    return r;
}

export async function updateIncidentAction(
    id: string,
    body: Schemas['UpdateStatusIncidentRequest'],
): Promise<ActionResult<Incident>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Incident>(
                    `/platform/status/incidents/${encodeURIComponent(id)}`,
                    { method: 'PATCH', body },
                )
            ).data,
        t('ops.incidents.saved'),
    );
    refresh('/status-incidents');
    return r;
}

export async function addIncidentUpdateAction(
    id: string,
    body: Schemas['StatusIncidentUpdateInput'],
): Promise<ActionResult<Incident>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Incident>(
                    `/platform/status/incidents/${encodeURIComponent(id)}/updates`,
                    { method: 'POST', body },
                )
            ).data,
        t('ops.incidents.posted'),
    );
    refresh('/status-incidents');
    return r;
}

export async function deleteIncidentAction(id: string): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/status/incidents/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }).then(() => undefined),
        t('ops.incidents.deleted'),
    );
    refresh('/status-incidents');
    return r;
}

export async function updateAlertSettingsAction(
    body: Schemas['AlertSettings'],
): Promise<ActionResult<Schemas['AlertSettingsView']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['AlertSettingsView']>('/platform/alerts', {
                    method: 'PUT',
                    body,
                })
            ).data,
        t('ops.alerts.saved'),
    );
    refresh('/settings/alerts');
    return r;
}

export async function sendTestAlertAction(
    to: string,
): Promise<ActionResult<Schemas['AlertEvent']>> {
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['AlertEvent']>('/platform/alerts/test', {
                    method: 'POST',
                    body: to ? { to } : {},
                })
            ).data,
    );
    refresh('/settings/alerts');
    return r;
}

export async function updateErrorGroupAction(
    id: string,
    status: Schemas['ErrorGroupStatus'],
): Promise<ActionResult<Schemas['ErrorGroupDetail']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['ErrorGroupDetail']>(
                    `/platform/errors/${encodeURIComponent(id)}`,
                    { method: 'PATCH', body: { status } },
                )
            ).data,
        t('ops.errors.detail.saved'),
    );
    refresh('/errors');
    return r;
}
