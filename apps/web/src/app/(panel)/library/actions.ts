'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage, runAction } from '@/lib/server/actions';
import type {
    ActionResult,
    MediaAsset,
    MediaAssetDetail,
    MediaFolder,
    MediaLibrarySummary,
    Schemas,
    WhatsAppAccount,
} from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KINDS = ['image', 'video', 'document', 'audio'];

/** A page of library files (the picker and "load more"). */
export async function listLibraryAction(f: {
    q?: string;
    kind?: string;
    /** Only files directly in this folder ('' = in none). */
    folder?: string;
    tag?: string;
    owner?: string;
    visibility?: 'private' | 'team';
    cursor?: string;
    limit?: number;
}): Promise<ActionResult<{ assets: MediaAsset[]; next?: string }>> {
    const q = new URLSearchParams();
    if (f.q?.trim()) q.set('q', f.q.trim().slice(0, 120));
    if (f.kind && KINDS.includes(f.kind)) q.set('kind', f.kind);
    if (f.folder !== undefined) q.set('folder', f.folder.slice(0, 120));
    if (f.tag) q.set('tag', f.tag.slice(0, 60));
    if (f.owner && UUID.test(f.owner)) q.set('owner_id', f.owner);
    if (f.visibility) {
        q.set('visibility', f.visibility === 'team' ? 'team' : 'private');
    }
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

/** Moves or shares several files; says how many could not be changed. */
export async function updateAssetsAction(
    ids: string[],
    change: { folder: string } | { visibility: 'team' },
): Promise<ActionResult<{ done: number; failed: number }>> {
    const valid = [...new Set(ids)].filter((id) => UUID.test(id)).slice(0, 200);
    const body: Schemas['MediaAssetUpdate'] =
        'folder' in change ? { folder: change.folder } : { visibility: 'team' };
    let done = 0;
    let last: unknown;
    for (const id of valid) {
        try {
            await api(`/library/assets/${id}`, { method: 'PATCH', body });
            done++;
        } catch (err) {
            last = err;
        }
    }
    revalidatePath('/library');
    // Nothing changed: the reason is worth more than a count.
    if (!done && last) return runAction(() => Promise.reject(last));
    return {
        ok: true,
        data: { done, failed: valid.length - done },
    };
}

/** Deletes several files; those still in use stay and are named. */
export async function deleteAssetsAction(
    ids: string[],
): Promise<ActionResult<{ deleted: string[]; inUse: number; failed: number }>> {
    const deleted: string[] = [];
    let inUse = 0;
    let failed = 0;
    for (const id of [...new Set(ids)].slice(0, 200)) {
        if (!UUID.test(id)) continue;
        try {
            await api(`/library/assets/${id}`, { method: 'DELETE' });
            deleted.push(id);
        } catch (err) {
            if (err instanceof ApiError && err.code === 'ASSET_IN_USE') inUse++;
            else failed++;
        }
    }
    revalidatePath('/library');
    return { ok: true, data: { deleted, inUse, failed } };
}

export async function createFolderAction(
    path: string,
): Promise<ActionResult<MediaFolder>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<MediaFolder>('/library/folders', {
                    method: 'POST',
                    body: { path },
                })
            ).data,
        t('library.folders.created'),
    );
    revalidatePath('/library');
    return res;
}

/** Renames or moves a folder; its files and subfolders go with it. */
export async function renameFolderAction(
    path: string,
    newPath: string,
): Promise<ActionResult<MediaFolder>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<MediaFolder>('/library/folders', {
                    method: 'PATCH',
                    body: { path, new_path: newPath },
                })
            ).data,
        t('library.folders.renamed'),
    );
    revalidatePath('/library');
    return res;
}

/** Removes a folder; its files go to the folder above. */
export async function removeFolderAction(path: string): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await api(`/library/folders?${new URLSearchParams({ path })}`, {
            method: 'DELETE',
        });
        return undefined;
    }, t('library.folders.removed'));
    revalidatePath('/library');
    return res;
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

/** The connected WhatsApp accounts whose templates can be read from Meta. */
export async function templateAccountsAction(): Promise<
    ActionResult<{ id: string; name: string }[]>
> {
    return runAction(async () =>
        (await api<WhatsAppAccount[]>('/channels/accounts')).data
            .filter((a) => a.status !== 'disabled')
            .map((a) => ({ id: a.id, name: a.name })),
    );
}

/** Copies the images of an account's synced templates to the team's files. */
export async function importTemplateMediaAction(
    accountId: string,
): Promise<ActionResult<Schemas['TemplateMediaImport']>> {
    if (!UUID.test(accountId)) throw new Error('invalid id');
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['TemplateMediaImport']>(
                    '/library/template-media',
                    {
                        method: 'POST',
                        body: {
                            account_id: accountId,
                            folder: t('library.fromTemplates.folder'),
                        },
                        timeoutMs: 60_000,
                    },
                )
            ).data,
    );
    revalidatePath('/library');
    return res;
}
