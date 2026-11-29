import { createApiClient } from '@/api/client';
import { parseWorkspaceHost, type WorkspaceHost } from '@/api/host';

export type VerifyResult =
    | { ok: true; host: WorkspaceHost }
    | { ok: false; reason: 'invalid' | 'unreachable' };

/**
 * Checks that a typed address is a Messora host: it must parse, and the
 * public status endpoint (`GET /api/v1/status`, any host, no sign-in) must
 * answer with a status.
 */
export async function verifyWorkspaceHost(
    input: string,
    {
        allowInsecure = __DEV__,
        fetch,
        timeoutMs = 8000,
    }: {
        allowInsecure?: boolean;
        fetch?: typeof globalThis.fetch;
        timeoutMs?: number;
    } = {},
): Promise<VerifyResult> {
    const host = parseWorkspaceHost(input, { allowInsecure });
    if (!host) return { ok: false, reason: 'invalid' };
    const client = createApiClient({
        origin: host.origin,
        host: host.host,
        fetch,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const { data, response } = await client.GET('/status', {
            signal: controller.signal,
        });
        if (response.ok && data && typeof data.status === 'string')
            return { ok: true, host };
        return { ok: false, reason: 'unreachable' };
    } catch {
        return { ok: false, reason: 'unreachable' };
    } finally {
        clearTimeout(timer);
    }
}
