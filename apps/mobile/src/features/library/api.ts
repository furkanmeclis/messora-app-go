import {
    keepPreviousData,
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { File, UploadType } from 'expo-file-system';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { appVersionHeaders } from '@/api/app-version';
import { ApiError, toApiError } from '@/api/errors';
import { apiBaseUrl } from '@/api/host';
import { normalizeFilters } from '@/api/keys';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { sessions } from '@/auth/session';
import type { Workspace } from '@/workspace/workspaces';

export type MediaAsset = Schemas['MediaAsset'];
export type MediaAssetDetail = Schemas['MediaAssetDetail'];
export type MediaKind = Schemas['MediaAssetKind'];
export type Visibility = Schemas['MediaAssetVisibility'];

export type LibraryFilter = {
    q?: string;
    kind?: MediaKind;
    visibility?: Visibility;
    folder?: string;
    tag?: string;
};

export const libraryKeys = {
    all: (ws: string) => wsKey(ws, 'library'),
    settings: (ws: string) => wsKey(ws, 'library', 'settings'),
    assets: (ws: string, f?: LibraryFilter) =>
        f
            ? wsKey(ws, 'library', 'assets', normalizeFilters(f))
            : wsKey(ws, 'library', 'assets'),
    asset: (ws: string, id: string) => wsKey(ws, 'library', 'asset', id),
};

export const LIBRARY_PAGE = 60;

/** The library's files, page by page, newest first. */
export function useLibraryAssets(filter: LibraryFilter, enabled = true) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: libraryKeys.assets(ws.id, filter),
        enabled,
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) =>
            unwrap(
                api.GET('/library/assets', {
                    params: {
                        query: {
                            q: filter.q?.trim() || undefined,
                            kind: filter.kind,
                            visibility: filter.visibility,
                            folder: filter.folder || undefined,
                            tag: filter.tag || undefined,
                            cursor: pageParam,
                            limit: LIBRARY_PAGE,
                        },
                    },
                }),
            ),
        getNextPageParam: (last) => last.meta.next_cursor || undefined,
        placeholderData: keepPreviousData,
    });
}

/** The library's settings and usage (GET /library). */
export function useLibrary() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: libraryKeys.settings(ws.id),
        staleTime: 60_000,
        queryFn: async () => (await unwrap(api.GET('/library'))).data,
    });
}

/** One file with where it is used. */
export function useLibraryAsset(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: libraryKeys.asset(ws.id, id ?? '-'),
        enabled: Boolean(id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/library/assets/{assetId}', {
                        params: { path: { assetId: id! } },
                    }),
                )
            ).data,
    });
}

/** Reads one file when it is needed (a quick reply's). */
export function useFetchLibraryAsset() {
    const { api } = useApi();
    return async (id: string): Promise<MediaAsset> =>
        (
            await unwrap(
                api.GET('/library/assets/{assetId}', {
                    params: { path: { assetId: id } },
                }),
            )
        ).data;
}

export type UpdateAsset = Schemas['MediaAssetUpdate'];

/** Changes the library settings (library.manage). */
export function useUpdateLibrarySettings() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['LibrarySettings']) =>
            (await unwrap(api.PUT('/library/settings', { body }))).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: libraryKeys.settings(ws.id) }),
    });
}

/** A short-lived link that opens the file without signing in. */
export function useAssetLink() {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (args: { id: string; expiresInSeconds?: number }) =>
            (
                await unwrap(
                    api.POST('/library/assets/{assetId}/link', {
                        params: { path: { assetId: args.id } },
                        body: args.expiresInSeconds
                            ? { expires_in_seconds: args.expiresInSeconds }
                            : {},
                    }),
                )
            ).data,
    });
}

/** Splits "a, b ,c" into trimmed, unique tags (the API's limits). */
export function parseTags(input: string): string[] {
    const out: string[] = [];
    for (const raw of input.split(',')) {
        const tag = raw.trim().slice(0, 40);
        if (tag && !out.includes(tag)) out.push(tag);
    }
    return out.slice(0, 20);
}

/** The files of all loaded pages. */
export function flattenPages(
    data: { pages: { data: MediaAsset[] }[] } | undefined,
): MediaAsset[] {
    return data?.pages.flatMap((p) => p.data) ?? [];
}

export function useUpdateAsset(id: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: UpdateAsset) =>
            (
                await unwrap(
                    api.PATCH('/library/assets/{assetId}', {
                        params: { path: { assetId: id } },
                        body,
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: libraryKeys.all(ws.id) }),
    });
}

export function useDeleteAsset() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        /** `force` deletes a file that live sends still use (409 ASSET_IN_USE). */
        mutationFn: async (arg: string | { id: string; force?: boolean }) => {
            const { id, force } =
                typeof arg === 'string' ? { id: arg, force: false } : arg;
            return unwrapEmpty(
                api.DELETE('/library/assets/{assetId}', {
                    params: {
                        path: { assetId: id },
                        query: force ? { force: true } : {},
                    },
                }),
            );
        },
        onSuccess: (_r, arg) => {
            // The deleted file's own query goes first: refetching it would
            // flash a "not found" error before the screen closes.
            qc.removeQueries({
                queryKey: libraryKeys.asset(
                    ws.id,
                    typeof arg === 'string' ? arg : arg.id,
                ),
            });
            return qc.invalidateQueries({ queryKey: libraryKeys.all(ws.id) });
        },
    });
}

/** A local file to add to the library (from the camera, photos or files). */
export type LocalFile = {
    uri: string;
    filename: string;
    mimeType: string;
    width?: number;
    height?: number;
    durationMs?: number;
};

/**
 * Uploads a local file to the library (POST /library/assets, the raw
 * bytes) with the native uploader, which streams the file.
 */
export async function uploadLibraryAsset(
    ws: Workspace,
    file: LocalFile,
    opts: {
        visibility?: Visibility;
        folder?: string;
        tags?: string[];
        /** Bytes sent of the total, as the native uploader reports them. */
        onProgress?: (sent: number, total: number) => void;
        /** Cancels the upload (the promise rejects with UploadCancelled). */
        signal?: AbortSignal;
    } = {},
): Promise<MediaAsset> {
    const q = new URLSearchParams({ filename: file.filename.slice(0, 240) });
    if (opts.visibility) q.set('visibility', opts.visibility);
    if (opts.folder) q.set('folder', opts.folder);
    if (opts.tags?.length) q.set('tags', opts.tags.join(','));
    if (file.width) q.set('width', String(Math.round(file.width)));
    if (file.height) q.set('height', String(Math.round(file.height)));
    if (file.durationMs)
        q.set('duration_ms', String(Math.round(file.durationMs)));
    const url = `${apiBaseUrl(ws.origin)}/library/assets?${q}`;
    const local = new File(file.uri);
    const send = async (token: string | null) => {
        const options = {
            httpMethod: 'POST' as const,
            uploadType: UploadType.BINARY_CONTENT,
            mimeType: file.mimeType,
            headers: {
                Accept: 'application/json',
                'Content-Type': file.mimeType,
                ...appVersionHeaders(),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
        };
        if (opts.signal?.aborted) throw new UploadCancelled();
        // With progress or cancelling, an upload task; otherwise one call.
        if (
            (opts.onProgress || opts.signal) &&
            typeof local.createUploadTask === 'function'
        ) {
            const task = local.createUploadTask(url, {
                ...options,
                onProgress: ({ bytesSent, totalBytes }) =>
                    opts.onProgress?.(bytesSent, totalBytes),
            });
            const cancel = () => task.cancel();
            opts.signal?.addEventListener('abort', cancel);
            try {
                return await task.uploadAsync();
            } catch (e) {
                if (opts.signal?.aborted) throw new UploadCancelled();
                throw e;
            } finally {
                opts.signal?.removeEventListener('abort', cancel);
            }
        }
        return local.upload(url, options);
    };
    let token = await sessions.accessToken(ws.id);
    let res = await send(token);
    if (res.status === 401 && token) {
        token = await sessions.renewAfterExpiry(ws.id, token);
        res = await send(token);
    }
    let body: unknown;
    try {
        body = JSON.parse(res.body);
    } catch {
        body = undefined;
    }
    if (res.status < 200 || res.status >= 300)
        throw toApiError(res.status, body);
    const data = (body as { data?: MediaAsset } | undefined)?.data;
    if (!data) throw new ApiError(res.status, 'upload_failed', 'Upload failed');
    return data;
}

/** An upload the user cancelled. */
export class UploadCancelled extends Error {
    constructor() {
        super('Upload cancelled');
        this.name = 'UploadCancelled';
    }
}

/** Upload with cache invalidation, for screens. */
export function useUploadAsset() {
    const { ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (args: {
            file: LocalFile;
            visibility?: Visibility;
            folder?: string;
            tags?: string[];
            onProgress?: (sent: number, total: number) => void;
            signal?: AbortSignal;
        }) => uploadLibraryAsset(ws, args.file, args),
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: libraryKeys.all(ws.id) }),
    });
}

/** The URL of a file's bytes or preview (needs the bearer header). */
export function assetContentUrl(
    ws: Workspace,
    id: string,
    opts: { thumbnail?: boolean; conversationId?: string } = {},
): string {
    const q = new URLSearchParams();
    if (opts.thumbnail) q.set('thumbnail', 'true');
    if (opts.conversationId) q.set('conversation_id', opts.conversationId);
    const s = q.toString();
    return `${apiBaseUrl(ws.origin)}/library/assets/${id}/content${s ? `?${s}` : ''}`;
}

/** The MIME type → library kind, as the API classifies uploads. */
export function kindOfMime(mime: string): MediaKind {
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    return 'document';
}
