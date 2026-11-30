import { headers } from 'next/headers';

/**
 * The host the visitor opened (Caddy sets X-Forwarded-Host to the Host it
 * received), lower-cased; null when it is not a plain host[:port], so a
 * strange value never reaches the API.
 */
export async function requestHost(): Promise<string | null> {
    const h = await headers();
    const raw =
        h.get('x-forwarded-host')?.split(',')[0]?.trim() || h.get('host');
    if (!raw) return null;
    const host = raw.toLowerCase();
    return /^[a-z0-9.-]+(:\d{1,5})?$|^\[[0-9a-f:.]+\](:\d{1,5})?$/.test(host)
        ? host
        : null;
}

/**
 * The origin the visitor opened, e.g. https://app.messora.tech (canonical
 * and Open Graph URLs must be absolute); null without a usable host.
 */
export async function requestOrigin(): Promise<string | null> {
    const host = await requestHost();
    if (!host) return null;
    const proto = (await headers())
        .get('x-forwarded-proto')
        ?.split(',')[0]
        ?.trim()
        .toLowerCase();
    return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}

/** The CSP nonce src/proxy.ts made for this response. */
export async function cspNonce(): Promise<string | undefined> {
    return (await headers()).get('x-nonce') ?? undefined;
}
