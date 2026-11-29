'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage, runAction } from '@/lib/server/actions';
import type {
    ActionResult,
    MediaAsset,
    MediaAssetDetail,
    MediaLibrarySummary,
    Schemas,
} from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KINDS = ['image', 'video', 'document', 'audio'];

/** A page of library files (the picker and "load more"). */
export async function listLibraryAction(f: {
    q?: string;
    kind?: string;
    cursor?: string;
    limit?: number;
}): Promise<ActionResult<{ assets: MediaAsset[]; next?: string }>> {
    const q = new URLSearchParams();
    if (f.q?.trim()) q.set('q', f.q.trim().slice(0, 120));
    if (f.kind && KINDS.includes(f.kind)) q.set('kind', f.kind);
    if (f.cursor && UUID.test(f.cursor)) q.set('cursor', f.cursor);
    q.set('limit', String(Math.min(Math.max(f.limit ?? 60, 1), 200)));
    return runAction(async () => {
        const r = await api<MediaAsset[]>(`/library/assets?${q}`);
        return { assets: r.data, next: r.nextCursor };
    });
}

/** Usage, facets and the share default (the picker reads the default). */
export async function librarySummaryAction(): Promise<
    ActionResult<MediaLibrarySummary>
> {
    return runAction(
        async () => (await api<MediaLibrarySummary>('/library')).data,
    );
}

export async function getAssetAction(
    id: string,
): Promise<ActionResult<MediaAssetDetail>> {
    if (!UUID.test(id)) throw new Error('invalid id');
    return runAction(
        async () => (await api<MediaAssetDetail>(`/library/assets/${id}`)).data,
    );
}

export async function updateAssetAction(
    id: string,
    change: Schemas['MediaAssetUpdate'],
): Promise<ActionResult<MediaAsset>> {
    if (!UUID.test(id)) throw new Error('invalid id');
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<MediaAsset>(`/library/assets/${id}`, {
                    method: 'PATCH',
                    body: change,
                })
            ).data,
        t('library.detail.saved'),
    );
    revalidatePath('/library');
    return res;
}

export type DeleteResult =
    | ActionResult
    | {
          ok: false;
          code: 'ASSET_IN_USE';
          message: string;
          uses: { kind: string; id: string; label: string }[];
      };

/** Deletes a file; while it is in use the answer names the uses. */
export async function deleteAssetAction(
    id: string,
    force: boolean,
): Promise<DeleteResult> {
    if (!UUID.test(id)) throw new Error('invalid id');
    const t = await getT();
    try {
        await api(`/library/assets/${id}${force ? '?force=true' : ''}`, {
            method: 'DELETE',
        });
    } catch (err) {
        if (err instanceof ApiError && err.code === 'ASSET_IN_USE') {
            return {
                ok: false,
                code: 'ASSET_IN_USE',
                message: await errorMessage(err),
                uses: err.details
                    .filter((d) => d.field && d.code)
                    .map((d) => ({
                        kind: d.field ?? '',
                        id: d.code,
                        label: d.message ?? '',
                    })),
            };
        }
        return runAction(() => Promise.reject(err));
    }
    revalidatePath('/library');
    return { ok: true, data: undefined, message: t('library.delete.deleted') };
}

/** A signed link of a file (an hour, this workspace's address only). */
export async function assetLinkAction(
    id: string,
): Promise<ActionResult<{ url: string; expires_at: string }>> {
    if (!UUID.test(id)) throw new Error('invalid id');
    return runAction(
        async () =>
            (
                await api<{ url: string; expires_at: string }>(
                    `/library/assets/${id}/link`,
                    { method: 'POST', body: {} },
                )
            ).data,
    );
}

export async function saveLibrarySettingsAction(
    shareByDefault: boolean,
): Promise<ActionResult<Schemas['LibrarySettings']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['LibrarySettings']>('/library/settings', {
                    method: 'PUT',
                    body: { share_by_default: shareByDefault },
                })
            ).data,
        t('library.settings.saved'),
    );
    revalidatePath('/library');
    return res;
}

/** A library file as the example of a media-header template (its handle). */
export async function templateSampleFromLibraryAction(
    accountId: string,
    assetId: string,
): Promise<ActionResult<Schemas['TemplateSample']>> {
    if (!UUID.test(accountId) || !UUID.test(assetId)) {
        throw new Error('invalid id');
    }
    return runAction(
        async () =>
            (
                await api<Schemas['TemplateSample']>(
                    '/templates/samples/library',
                    {
                        method: 'POST',
                        body: { account_id: accountId, asset_id: assetId },
                    },
                )
            ).data,
    );
}
