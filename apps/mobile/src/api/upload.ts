import { File, UploadType } from 'expo-file-system';

import { sessions } from '@/auth/session';
import type { Workspace } from '@/workspace/workspaces';

import { appVersionHeaders } from './app-version';
import { ApiError, toApiError } from './errors';
import { apiBaseUrl } from './host';

/** An upload the user cancelled. */
export class UploadCancelled extends Error {
    constructor() {
        super('Upload cancelled');
        this.name = 'UploadCancelled';
    }
}

/**
 * POSTs a local file's bytes to an upload operation with the native
 * uploader, which streams the file, and answers with its `data`.
 */
export async function uploadFile<T>(
    ws: Workspace,
    /** Below /api/v1, with its query. */
    path: string,
    file: { uri: string; mimeType: string },
    opts: {
        /** Bytes sent of the total, as the native uploader reports them. */
        onProgress?: (sent: number, total: number) => void;
        /** Cancels the upload (the promise rejects with UploadCancelled). */
        signal?: AbortSignal;
    } = {},
): Promise<T> {
    const url = `${apiBaseUrl(ws.origin)}${path}`;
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
    const data = (body as { data?: T } | undefined)?.data;
    if (!data) throw new ApiError(res.status, 'upload_failed', 'Upload failed');
    return data;
}
