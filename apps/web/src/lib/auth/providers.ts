/** External sign-in providers. */
export const PROVIDERS = ['github', 'google', 'apple'] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_LABELS: Record<Provider, string> = {
    github: 'GitHub',
    google: 'Google',
    apple: 'Apple',
};

export function isProvider(v: string): v is Provider {
    return (PROVIDERS as readonly string[]).includes(v);
}

/** Error codes the sign-in pages explain (signin.oauth.errors.*). */
export const OAUTH_ERROR_CODES = [
    'OAUTH_PROVIDER_DISABLED',
    'OAUTH_STATE_INVALID',
    'OAUTH_FAILED',
    'OAUTH_EMAIL_UNVERIFIED',
    'OAUTH_NO_ACCOUNT',
    'OAUTH_RELAY_NO_ACCOUNT',
    'OAUTH_ACCOUNT_UNVERIFIED',
    'OAUTH_IDENTITY_TAKEN',
    'OAUTH_ALREADY_LINKED',
    'INVALID_CREDENTIALS',
    'denied',
] as const;
export type OAuthErrorCode = (typeof OAUTH_ERROR_CODES)[number] | 'generic';

export function oauthErrorCode(v: string | undefined): OAuthErrorCode | null {
    if (!v) return null;
    return (OAUTH_ERROR_CODES as readonly string[]).includes(v)
        ? (v as OAuthErrorCode)
        : 'generic';
}
