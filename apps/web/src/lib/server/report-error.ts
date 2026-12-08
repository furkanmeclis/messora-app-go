import { isNetworkNoise } from '../client-error';
import { isSessionEnd } from '../session-end';
import { serverConfig } from './config';

/** The report of a failed server render, or null when it is not a bug. */
export function serverErrorReport(
    err: unknown,
    path: string,
    route: string,
): { kind: string; message: string; stack: string; path: string } | null {
    if (isNetworkNoise(err) || isSessionEnd(err)) return null;
    const e = err instanceof Error ? err : new Error(String(err));
    // The browser went away while the page was streaming.
    if (e.name === 'ResponseAborted') return null;
    const digest = (err as { digest?: unknown } | null)?.digest;
    const code = (err as { code?: unknown } | null)?.code;
    return {
        kind: 'unhandled',
        message:
            `Server render: ${e.name}: ${typeof code === 'string' ? `${code}: ` : ''}${e.message}`.slice(
                0,
                1000,
            ),
        stack: [
            typeof digest === 'string' ? `digest ${digest}` : '',
            `route ${route}`,
            e.stack ?? '',
        ]
            .filter(Boolean)
            .join('\n')
            .slice(0, 8000),
        // The path only: a query string may carry tokens.
        path: (path.split(/[?#]/)[0] ?? '').slice(0, 300),
    };
}

/** Sends the report to the API's error tracking. Never throws. */
export async function reportServerError(
    err: unknown,
    path: string,
    route: string,
): Promise<void> {
    try {
        const body = serverErrorReport(err, path, route);
        if (!body) return;
        const { apiInternalUrl, bffSharedSecret } = serverConfig();
        await fetch(`${apiInternalUrl}/api/v1/client-errors`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Messora-BFF': bffSharedSecret,
                'X-Request-ID': crypto.randomUUID(),
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(3000),
        });
    } catch {
        // Best effort: the server log has the error as well.
    }
}
