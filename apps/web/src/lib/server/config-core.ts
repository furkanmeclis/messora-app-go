/**
 * Server-side configuration for the BFF. Secrets are read from the process
 * environment or from the file `messora init` writes (MESSORA_SECRETS_FILE),
 * and never reach client bundles: import it through config.ts (`server-only`),
 * except from the edge proxy.
 */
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
};

let cached: ServerConfig | undefined;

/** The settings the BFF reads; the secrets file may supply any of them. */
const KEYS = [
    'BFF_SHARED_SECRET',
    'MESSORA_API_INTERNAL_URL',
    'PUBLIC_APP_URL',
    'TURNSTILE_SITEKEY',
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
    };
    return cached;
}
