/**
 * Server-side configuration for the BFF. Secrets are read from the process
 * environment or from the file `messora init` writes (MESSORA_SECRETS_FILE),
 * and never reach client bundles: import it through config.ts (`server-only`),
 * except from the edge proxy.
 */
import { assetOrigin } from '@/lib/csp';

export type ServerConfig = {
    apiInternalUrl: string;
    bffSharedSecret: string;
    publicAppUrl: string;
    /** HTTPS deployments get `__Host-` prefixed, Secure cookies. */
    secureCookies: boolean;
    /**
     * Cloudflare Turnstile public site key for the sign-up and password-reset
     * widgets. Empty disables the widget; pair it with the API's
     * TURNSTILE_SECRET. Public, so it is safe to send to the browser.
     */
    turnstileSitekey: string;
    /**
     * Origin of the CDN in front of the public bucket (the API's
     * PUBLIC_ASSET_BASE_URL, same variable), or ''. The pages' CSP lets
     * images and media load from it.
     */
    publicAssetOrigin: string;
};

let cached: ServerConfig | undefined;

/**
 * PUBLIC_ASSET_BASE_URL as an origin for the CSP. A value that is not an
 * absolute URL (https when the panel runs on https) is left out with an
 * error in the log: the pages keep working and the CDN's files simply do
 * not load, as before the variable was set.
 */
function publicAssetOrigin(raw: string, secure: boolean): string {
    const origin = assetOrigin(raw, secure);
    if (origin === null) {
        console.error(
            `PUBLIC_ASSET_BASE_URL is ignored by the panel: it must be an absolute ${secure ? 'https ' : ''}URL such as https://cdn.example.com`,
        );
        return '';
    }
    return origin;
}

/** The settings the BFF reads; the secrets file may supply any of them. */
const KEYS = [
    'BFF_SHARED_SECRET',
    'MESSORA_API_INTERNAL_URL',
    'PUBLIC_APP_URL',
    'TURNSTILE_SITEKEY',
    'PUBLIC_ASSET_BASE_URL',
] as const;

/**
 * Loads the secrets file into the process environment with Node's own
 * dotenv loader, so the BFF reads every setting from one place. Values set
 * in the environment win. A variable that is set but empty counts as unset
 * and the file fills it (Node keeps any variable that exists, even an empty
 * one, hence the delete).
 */
function loadSecretsFile(path: string) {
    for (const key of KEYS) {
        if (!process.env[key]?.trim()) delete process.env[key];
    }
    try {
        process.loadEnvFile(path);
    } catch (err) {
        throw new Error(
            `Cannot read MESSORA_SECRETS_FILE: ${(err as NodeJS.ErrnoException).code ?? 'unknown error'}`,
        );
    }
}

export function serverConfig(): ServerConfig {
    if (cached) return cached;

    const path = process.env.MESSORA_SECRETS_FILE;
    if (path) loadSecretsFile(path);
    const pick = (key: (typeof KEYS)[number]) => process.env[key]?.trim() || '';

    const bffSharedSecret = pick('BFF_SHARED_SECRET');
    if (bffSharedSecret.length < 32) {
        throw new Error(
            'BFF_SHARED_SECRET is missing or shorter than 32 characters',
        );
    }
    const publicAppUrl = (pick('PUBLIC_APP_URL') || 'http://localhost').replace(
        /\/+$/,
        '',
    );
    cached = {
        apiInternalUrl: (
            pick('MESSORA_API_INTERNAL_URL') || 'http://messora-api:8080'
        ).replace(/\/+$/, ''),
        bffSharedSecret,
        publicAppUrl,
        secureCookies: publicAppUrl.startsWith('https://'),
        turnstileSitekey: pick('TURNSTILE_SITEKEY'),
        publicAssetOrigin: publicAssetOrigin(
            pick('PUBLIC_ASSET_BASE_URL'),
            publicAppUrl.startsWith('https://'),
        ),
    };
    return cached;
}
