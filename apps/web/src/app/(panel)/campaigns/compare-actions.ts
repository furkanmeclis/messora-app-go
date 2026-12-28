'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import type { ActionResult, Campaign, Schemas } from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(...ids: string[]) {
    if (!ids.every((id) => UUID.test(id))) throw new Error('invalid id');
}

export type CampaignLabel = Schemas['CampaignLabel'];
export type CampaignLabelRef = Schemas['CampaignLabelRef'];
export type ComparisonExport = Schemas['CampaignComparisonExport'];

/** Creates a label (id null) or changes one. */
export async function saveLabelAction(
    id: string | null,
    body: Schemas['CreateCampaignLabelRequest'],
): Promise<ActionResult<CampaignLabel>> {
    if (id) check(id);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<CampaignLabel>(
                    id ? `/campaign-labels/${id}` : '/campaign-labels',
                    { method: id ? 'PATCH' : 'POST', body },
                )
            ).data,
        id ? t('compare.labels.saved') : undefined,
    );
    if (res.ok) revalidatePath('/campaigns');
    return res;
}

export async function deleteLabelAction(id: string): Promise<ActionResult> {
    check(id);
    const t = await getT();
    const res = await runAction(async () => {
        await api(`/campaign-labels/${id}`, { method: 'DELETE' });
        return undefined;
    }, t('compare.labels.deleted'));
    if (res.ok) revalidatePath('/campaigns');
    return res;
}

export async function mergeLabelAction(
    id: string,
    into: string,
): Promise<ActionResult<CampaignLabel>> {
    check(id, into);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<CampaignLabel>(`/campaign-labels/${id}/merge`, {
                    method: 'POST',
                    body: { into_label_id: into },
                })
            ).data,
        t('compare.labels.merged'),
    );
    if (res.ok) revalidatePath('/campaigns');
    return res;
}

/** Replaces one campaign's labels. */
export async function setCampaignLabelsAction(
    campaign: string,
    labels: string[],
): Promise<ActionResult<Campaign>> {
    check(campaign, ...labels);
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Campaign>(`/campaigns/${campaign}/labels`, {
                    method: 'PUT',
                    body: { label_ids: labels },
                })
            ).data,
        t('compare.labels.saved'),
    );
    if (res.ok) revalidatePath('/campaigns');
    return res;
}

/** Adds labels to campaigns and removes labels from them. */
export async function assignLabelsAction(
    campaigns: string[],
    change: { add?: string[]; remove?: string[] },
): Promise<ActionResult<{ changed: number }>> {
    check(...campaigns, ...(change.add ?? []), ...(change.remove ?? []));
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<{ changed: number }>('/campaign-labels/assign', {
                    method: 'POST',
                    body: { campaign_ids: campaigns, ...change },
                })
            ).data,
        t('compare.labels.saved'),
    );
    if (res.ok) revalidatePath('/campaigns');
    return res;
}

/** Started campaigns to choose from, newest first. */
export async function findCampaignsAction(
    text: string,
): Promise<
    ActionResult<Pick<Campaign, 'id' | 'name' | 'started_at' | 'labels'>[]>
> {
    const q = new URLSearchParams({ limit: '50', sort: 'activity' });
    if (text.trim()) q.set('q', text.trim().slice(0, 100));
    return runAction(async () =>
        (await api<Campaign[]>(`/campaigns?${q}`)).data
            .filter((c) => c.started_at)
            .map(({ id, name, started_at, labels }) => ({
                id,
                name,
                started_at,
                labels,
            })),
    );
}

export async function requestComparisonExportAction(
    body: Schemas['CampaignComparisonExportRequest'],
): Promise<ActionResult<ComparisonExport>> {
    return runAction(
        async () =>
            (
                await api<ComparisonExport>('/campaigns/compare/exports', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
}

export async function comparisonExportAction(
    id: string,
): Promise<ActionResult<ComparisonExport | null>> {
    check(id);
    return runAction(
        async () =>
            (
                await api<ComparisonExport[]>('/campaigns/compare/exports')
            ).data.find((e) => e.id === id) ?? null,
    );
}
