/** Passkeys and sign-in with GitHub, Google and Apple. */
const signin = {
    passkey: {
        button: 'Use a passkey',
        signingIn: 'Signing in…',
        or: 'or',
        unsupported: 'This browser cannot use passkeys.',
        cancelled: 'The passkey prompt was closed. Try again.',
        failed: 'This passkey could not be verified. Try again, or use your password.',
    },
    oauth: {
        continueWith: 'Continue with {provider}',
        signupWith: 'Sign up with {provider}',
        appleContinue: 'Continue with Apple',
        appleSignup: 'Sign up with Apple',
        moveOn: 'Continue',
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
            OAUTH_RELAY_NO_ACCOUNT:
                'Apple hides your e-mail address, so Messora cannot find the account or invitation it belongs to. Sign in with the address you were invited with, then link Apple under Account → Security.',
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
        relayNotice:
            'Apple hides your own address: messages to this one are forwarded to you. If you already have an account or an invitation at another address, sign in with that one and link Apple under Account → Security.',
    },
    offer: {
        title: 'Skip the password next time',
        body: 'Add a passkey on this device: your fingerprint, face or device PIN is enough, no password and no code.',
        add: 'Add a passkey',
        later: 'Not now',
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
        addHint:
            'After the code, the browser asks for your fingerprint, face or PIN.',
        addedBody:
            'Next time you can sign in with “{name}”, without a password or code.',
        removedBody: '“{name}” can no longer be used to sign in.',
        cancelled: 'The browser’s window was closed or timed out.',
    },
    linked: {
        title: 'Linked accounts',
        description:
            'Sign in with GitHub, Google or Apple. Linking and unlinking need a fresh confirmation.',
        link: 'Link',
        unlink: 'Unlink',
        unlinkTitle: 'Unlink {provider}?',
        unlinkBody:
            'You can no longer sign in with it. Your password keeps working.',
        linkedAs: 'Linked as {email}',
        relay: 'Apple hides your address and forwards messages from this one to you.',
        relayOff:
            'You turned off forwarding for this address at Apple: messages to it do not reach you.',
        notLinked: 'Not linked',
        linkedDone: '{provider} account linked.',
        unlinked: '{provider} account unlinked.',
    },
    admin: {
        nav: 'Sign-in methods',
        accountNav: 'My account',
        title: 'Sign-in methods',
        description:
            'GitHub, Google and Apple sign-in for companies’ people. Each is off until you add its details and turn it on.',
        allowSignup: 'Allow sign-up with GitHub, Google or Apple',
        allowSignupHint:
            'A person without an account may start sign-up with a provider (its verified address is used).',
        emailCode: 'E-mail code on new devices',
        emailCodeHint:
            'People without two-factor authentication enter a code from an e-mail after their password on a device we do not recognise. Send a test e-mail from the platform settings before you turn this on.',
        mailMissing:
            'The platform’s e-mail sender is not set up, so this cannot be turned on.',
        olderApps: 'Allow older app versions',
        olderAppsHint:
            'Versions before {version} do not know the code step and sign in without it for now. Turn this off once {version} is in the stores, or set the minimum app version to {version}.',
        olderOpen:
            'Older versions that can sign in without a code now: {platforms}',
        olderClosed: 'No older version can sign in without a code now.',
        appPasskeys: 'Passkeys in the mobile app',
        appPasskeysHint:
            'When you turn this on, the server checks the two association files on the base domain.',
        appPasskeysMissing:
            'Set the app’s identifiers on the server first. Missing: {missing}',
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
        apple: {
            keySet: 'Private key saved — paste a new one to replace it',
            keyUnset: 'Private key not set',
            servicesId: 'Services ID',
            teamId: 'Team ID',
            keyId: 'Key ID',
            key: 'Private key (.p8)',
            keyHint:
                'Paste the whole content of the .p8 file. Apple lets you download it once; Messora stores it encrypted and never shows it again.',
            returnUrl: 'Return URL',
            returnUrlHint:
                'Register it at the Services ID, with {domain} as the domain.',
            notificationUrl: 'Notification endpoint',
            notificationHint:
                'Register it at the app’s primary App ID (Server-to-Server Notification Endpoint). Apple reports there when a person ends the connection.',
            bundleId: 'iOS bundle ID',
            bundleHint:
                'Without it, the iOS app does not offer Apple sign-in, and no Google sign-in either (App Store rule).',
            test: 'Test the key',
            notSigned: 'The stored key cannot sign. Paste the .p8 file again.',
            removeKey: 'Remove key',
            check: {
                accepted: 'Apple accepts the key for {id}.',
                refused:
                    'Apple refuses the key for {id}. Check the identifiers, and that the key is for Sign in with Apple and this app.',
                unknown: 'Apple did not answer for {id}. Try again later.',
            },
        },
        accountTitle: 'My account',
        accountDescription:
            'Your details, how the panel looks and how you sign in here.',
        accountProfile: 'My details',
        accountName: 'Name',
        accountEmail: 'E-mail',
        accountMfa: 'Two-factor authentication',
        accountSessionEnds: 'This session ends',
        accountAppearance: 'Language and appearance',
        accountAppearanceHint:
            'Applied as soon as you choose, in this browser only.',
    },
};
export default signin;
