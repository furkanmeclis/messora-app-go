/** Passkeys and sign-in with GitHub / Google (Phase 18 P7). */
const signin = {
    passkey: {
        button: 'Use a passkey',
        or: 'or',
        unsupported: 'This browser cannot use passkeys.',
        cancelled: 'The passkey prompt was closed. Try again.',
        failed: 'This passkey could not be verified. Try again, or use your password.',
    },
    oauth: {
        continueWith: 'Continue with {provider}',
        signupWith: 'Sign up with {provider}',
        errors: {
            OAUTH_PROVIDER_DISABLED: 'This sign-in method is not available.',
            OAUTH_STATE_INVALID:
                'The sign-in attempt expired or was already used. Start again.',
            OAUTH_FAILED:
                'The provider did not confirm the sign-in. Try again.',
            OAUTH_EMAIL_UNVERIFIED:
                'Your account there has no verified e-mail address. Verify it at the provider first.',
            OAUTH_NO_ACCOUNT:
                'There is no Messora account for this address. Sign in with your password, or ask for an invitation.',
            OAUTH_ACCOUNT_UNVERIFIED:
                'Confirm your Messora e-mail address first, then link this account.',
            OAUTH_IDENTITY_TAKEN:
                'This account is already linked to another Messora account.',
            OAUTH_ALREADY_LINKED:
                'An account of this provider is already linked. Unlink it first.',
            INVALID_CREDENTIALS:
                'Your account has no access to this workspace.',
            denied: 'The sign-in was cancelled at the provider.',
            generic: 'The sign-in did not work. Try again.',
        },
        signupNotice:
            '{provider} confirmed {email}. Choose a password and name your company to finish.',
    },
    passkeys: {
        title: 'Passkeys',
        description:
            'Sign in with your fingerprint, face or device PIN — no password, no code. A passkey counts as two-factor authentication.',
        add: 'Add a passkey',
        name: 'Device name',
        namePlaceholder: 'e.g. MacBook, iPhone',
        save: 'Save',
        none: 'No passkeys yet.',
        created: 'Added {date}',
        lastUsed: 'Last used {date}',
        neverUsed: 'Not used yet',
        synced: 'Synced',
        rename: 'Rename',
        remove: 'Remove',
        removeTitle: 'Remove this passkey?',
        removeBody: 'You can no longer sign in with it.',
        added: 'Passkey added.',
        renamed: 'Passkey renamed.',
        removed: 'Passkey removed.',
        unavailable:
            'Passkeys work at the Messora addresses (app.{base} and your company’s own sub-domain), not on custom domains.',
        unsupported: 'This browser cannot create passkeys.',
        totpCode: 'Authenticator code',
        totpHint:
            'Confirm with a code from your authenticator app to add or remove a passkey.',
    },
    linked: {
        title: 'Linked accounts',
        description:
            'Sign in with GitHub or Google. Linking and unlinking need a fresh confirmation.',
        link: 'Link',
        unlink: 'Unlink',
        unlinkTitle: 'Unlink {provider}?',
        unlinkBody:
            'You can no longer sign in with it. Your password keeps working.',
        linkedAs: 'Linked as {email}',
        notLinked: 'Not linked',
        linkedDone: '{provider} account linked.',
        unlinked: '{provider} account unlinked.',
    },
    admin: {
        nav: 'Sign-in methods',
        accountNav: 'My security',
        title: 'Sign-in methods',
        description:
            'GitHub and Google sign-in for companies’ people. Both are off until you add the client and turn them on.',
        allowSignup: 'Allow sign-up with GitHub or Google',
        allowSignupHint:
            'A person without an account may start sign-up with a provider (its verified address is used).',
        enabled: 'Enabled',
        clientId: 'Client ID',
        clientSecret: 'Client secret',
        secretSet: 'Saved — enter a new one to replace it',
        secretUnset: 'Not set',
        callbackUrl: 'Callback URL',
        callbackHint: 'Register this redirect URI at the provider.',
        mobileTitle: 'Mobile app',
        mobileHint:
            'The OAuth client IDs of the Messora app (Google Cloud → Credentials, type Android or iOS). Separate several with commas. Without one, the app does not offer Google sign-in.',
        androidClientIds: 'Android client IDs',
        iosClientIds: 'iOS client IDs',
        saved: 'Sign-in settings saved.',
        save: 'Save',
        clearSecret: 'Remove secret',
        accountTitle: 'My security',
        accountDescription:
            'Passkeys for the admin panel. Two-factor authentication stays on as the recovery path.',
    },
};
export default signin;
