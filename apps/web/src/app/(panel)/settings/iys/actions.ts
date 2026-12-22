'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { mergeKeywords, TURKISH_STOP_PHRASES } from '@/lib/iys';
import type { ActionResult, Schemas } from '@/lib/types';

const PAGE = '/settings/iys';
const UUID = /^[0-9a-f-]{36}$/;

type Settings = Schemas['IysSettings'];
type Report = Schemas['IysReport'];

/** Saves the İYS settings (credentials only when given). */
export async function saveIysSettingsAction(
    input: Schemas['IysSettingsInput'],
): Promise<ActionResult<Settings>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Settings>('/iys/settings', {
                    method: 'PUT',
                    body: input,
                })
            ).data,
        t('iys.settings.saved'),
    );
    if (res.ok) revalidatePath(PAGE);
    return res;
}

/** Tries the saved credentials against the integrator. */
export async function testIysConnectionAction(): Promise<
    ActionResult<Schemas['IysConnectionTest']>
> {
    const res = await runAction(
        async () =>
            (
                await api<Schemas['IysConnectionTest']>('/iys/settings/test', {
                    method: 'POST',
                })
            ).data,
    );
    revalidatePath(PAGE);
    return res;
}

/** A page of opt-out reports, newest first. */
export async function listIysReportsAction(
    state: Report['state'] | '',
    cursor: string,
): Promise<ActionResult<{ items: Report[]; next: string | null }>> {
    const q = new URLSearchParams({ limit: '50' });
    if (state) q.set('state', state);
    if (cursor && UUID.test(cursor)) q.set('cursor', cursor);
    return runAction(async () => {
        const r = await api<Report[]>(`/iys/reports?${q}`);
        return { items: r.data, next: r.nextCursor ?? null };
    });
}

/** Approves a report (or re-queues a failed one). */
export async function approveIysReportAction(
    id: string,
): Promise<ActionResult<Report>> {
    if (!UUID.test(id)) throw new Error('invalid id');
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Report>(`/iys/reports/${id}/approve`, {
                    method: 'POST',
                })
            ).data,
        t('iys.reports.approved'),
    );
}

/** Cancels a report with a reason. */
export async function cancelIysReportAction(
    id: string,
    reason: string,
): Promise<ActionResult<Report>> {
    if (!UUID.test(id)) throw new Error('invalid id');
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Report>(`/iys/reports/${id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                })
            ).data,
        t('iys.reports.cancelled'),
    );
}

/** Adds the suggested Turkish opt-out phrases to the stop words (D5: the
 * consent settings keep the one list). */
export async function addTurkishPhrasesAction(): Promise<
    ActionResult<Schemas['ConsentSettings']>
> {
    const t = await getT();
    const res = await runAction(async () => {
        const cur = (await api<Schemas['ConsentSettings']>('/settings/consent'))
            .data;
        return (
            await api<Schemas['ConsentSettings']>('/settings/consent', {
                method: 'PUT',
                body: {
                    ...cur,
                    keywords: {
                        ...cur.keywords,
                        stop: mergeKeywords(
                            cur.keywords.stop,
                            TURKISH_STOP_PHRASES,
                        ),
                    },
                },
            })
        ).data;
    }, t('iys.settings.phrasesAdded'));
    if (res.ok) revalidatePath(PAGE);
    return res;
}
