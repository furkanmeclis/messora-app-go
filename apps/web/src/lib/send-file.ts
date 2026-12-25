/**
 * Sends a file as the raw body of a POST (the BFF upload routes) with
 * progress and cancelling, which fetch cannot report. Browser only.
 */

export type SendOptions = {
    /** Aborts the upload (the promise resolves with `aborted`). */
    signal?: AbortSignal;
    /** The share of the bytes sent, 0…1. */
    onProgress?: (fraction: number) => void;
};

export type Sent<T> =
    | { ok: true; data: T }
    | {
          ok: false;
          status: number;
          message?: string;
          /** The code of the error's first detail. */
          detail?: string;
          aborted?: boolean;
      };

export function sendFile<T>(
    url: string,
    file: File,
    { signal, onProgress }: SendOptions = {},
): Promise<Sent<T>> {
    return new Promise((resolve) => {
        if (signal?.aborted) {
            resolve({ ok: false, status: 0, aborted: true });
            return;
        }
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);
        xhr.setRequestHeader(
            'Content-Type',
            file.type || 'application/octet-stream',
        );
        xhr.responseType = 'text';
        const abort = () => xhr.abort();
        signal?.addEventListener('abort', abort, { once: true });
        const done = (v: Sent<T>) => {
            signal?.removeEventListener('abort', abort);
            resolve(v);
        };
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && e.total > 0)
                onProgress?.(e.loaded / e.total);
        };
        xhr.onload = () => {
            type Body = {
                data?: T;
                error?: { message?: string; details?: { code?: string }[] };
            } | null;
            const body = ((): Body => {
                try {
                    return JSON.parse(xhr.responseText) as Body;
                } catch {
                    return null;
                }
            })();
            if (xhr.status >= 200 && xhr.status < 300 && body?.data) {
                done({ ok: true, data: body.data });
            } else {
                done({
                    ok: false,
                    status: xhr.status,
                    message: body?.error?.message,
                    detail: body?.error?.details?.[0]?.code,
                });
            }
        };
        xhr.onerror = () => done({ ok: false, status: 0 });
        xhr.onabort = () => done({ ok: false, status: 0, aborted: true });
        xhr.send(file);
    });
}
