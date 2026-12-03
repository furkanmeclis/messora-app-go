import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub / Google. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Passkey verwenden',
        or: 'oder',
        unsupported: 'Dieser Browser unterstützt keine Passkeys.',
        cancelled:
            'Die Passkey-Abfrage wurde geschlossen. Versuchen Sie es erneut.',
        failed: 'Dieser Passkey konnte nicht bestätigt werden. Versuchen Sie es erneut oder verwenden Sie Ihr Passwort.',
    },
    oauth: {
        continueWith: 'Weiter mit {provider}',
        signupWith: 'Mit {provider} registrieren',
        errors: {
            OAUTH_PROVIDER_DISABLED:
                'Diese Anmeldemethode ist nicht verfügbar.',
            OAUTH_STATE_INVALID:
                'Der Anmeldeversuch ist abgelaufen oder wurde bereits verwendet. Beginnen Sie erneut.',
            OAUTH_FAILED:
                'Der Anbieter hat die Anmeldung nicht bestätigt. Versuchen Sie es erneut.',
            OAUTH_EMAIL_UNVERIFIED:
                'Ihr Konto dort hat keine bestätigte E-Mail-Adresse. Bestätigen Sie sie zuerst beim Anbieter.',
            OAUTH_NO_ACCOUNT:
                'Für diese Adresse gibt es kein Messora-Konto. Melden Sie sich mit Ihrem Passwort an oder bitten Sie um eine Einladung.',
            OAUTH_ACCOUNT_UNVERIFIED:
                'Bestätigen Sie zuerst Ihre Messora-E-Mail-Adresse und verknüpfen Sie dann dieses Konto.',
            OAUTH_IDENTITY_TAKEN:
                'Dieses Konto ist bereits mit einem anderen Messora-Konto verknüpft.',
            OAUTH_ALREADY_LINKED:
                'Ein Konto dieses Anbieters ist bereits verknüpft. Heben Sie zuerst die Verknüpfung auf.',
            INVALID_CREDENTIALS:
                'Ihr Konto hat keinen Zugriff auf diesen Workspace.',
            denied: 'Die Anmeldung wurde beim Anbieter abgebrochen.',
            generic:
                'Die Anmeldung hat nicht funktioniert. Versuchen Sie es erneut.',
        },
        signupNotice:
            '{provider} hat {email} bestätigt. Wählen Sie ein Passwort und benennen Sie Ihr Unternehmen, um abzuschließen.',
    },
    passkeys: {
        title: 'Passkeys',
        description:
            'Melden Sie sich mit Fingerabdruck, Gesicht oder Geräte-PIN an – ohne Passwort, ohne Code. Ein Passkey gilt als Zwei-Faktor-Authentifizierung.',
        add: 'Passkey hinzufügen',
        name: 'Gerätename',
        namePlaceholder: 'z. B. MacBook, iPhone',
        save: 'Speichern',
        none: 'Noch keine Passkeys.',
        created: 'Hinzugefügt am {date}',
        lastUsed: 'Zuletzt verwendet am {date}',
        neverUsed: 'Noch nicht verwendet',
        synced: 'Synchronisiert',
        rename: 'Umbenennen',
        remove: 'Entfernen',
        removeTitle: 'Diesen Passkey entfernen?',
        removeBody: 'Sie können sich damit nicht mehr anmelden.',
        added: 'Passkey hinzugefügt.',
        renamed: 'Passkey umbenannt.',
        removed: 'Passkey entfernt.',
        unavailable:
            'Passkeys funktionieren unter den Messora-Adressen (app.{base} und der eigenen Subdomain Ihres Unternehmens), nicht unter eigenen Domains.',
        unsupported: 'Dieser Browser kann keine Passkeys erstellen.',
        totpCode: 'Authenticator-Code',
        totpHint:
            'Bestätigen Sie mit einem Code aus Ihrer Authenticator-App, um einen Passkey hinzuzufügen oder zu entfernen.',
    },
    linked: {
        title: 'Verknüpfte Konten',
        description:
            'Mit GitHub oder Google anmelden. Verknüpfen und Aufheben erfordern eine erneute Bestätigung.',
        link: 'Verknüpfen',
        unlink: 'Verknüpfung aufheben',
        unlinkTitle: 'Verknüpfung mit {provider} aufheben?',
        unlinkBody:
            'Sie können sich damit nicht mehr anmelden. Ihr Passwort funktioniert weiterhin.',
        linkedAs: 'Verknüpft als {email}',
        notLinked: 'Nicht verknüpft',
        linkedDone: '{provider}-Konto verknüpft.',
        unlinked: 'Verknüpfung mit {provider}-Konto aufgehoben.',
    },
    admin: {
        nav: 'Anmeldemethoden',
        accountNav: 'Meine Sicherheit',
        title: 'Anmeldemethoden',
        description:
            'Anmeldung mit GitHub und Google für die Mitarbeitenden der Unternehmen. Beide sind aus, bis Sie den Client hinzufügen und sie einschalten.',
        allowSignup: 'Registrierung mit GitHub oder Google erlauben',
        allowSignupHint:
            'Eine Person ohne Konto kann die Registrierung über einen Anbieter starten (dessen bestätigte Adresse wird verwendet).',
        enabled: 'Aktiviert',
        clientId: 'Client-ID',
        clientSecret: 'Client-Secret',
        secretSet: 'Gespeichert – geben Sie ein neues ein, um es zu ersetzen',
        secretUnset: 'Nicht festgelegt',
        callbackUrl: 'Callback-URL',
        callbackHint: 'Registrieren Sie diese Redirect-URI beim Anbieter.',
        mobileTitle: 'Mobile App',
        mobileHint:
            'Die OAuth-Client-IDs der Messora-App (Google Cloud → Anmeldedaten, Typ Android oder iOS). Mehrere durch Kommas trennen. Ohne ID bietet die App keine Google-Anmeldung an.',
        androidClientIds: 'Android-Client-IDs',
        iosClientIds: 'iOS-Client-IDs',
        saved: 'Anmeldeeinstellungen gespeichert.',
        save: 'Speichern',
        clearSecret: 'Secret entfernen',
        accountTitle: 'Meine Sicherheit',
        accountDescription:
            'Passkeys für das Admin-Panel. Die Zwei-Faktor-Authentifizierung bleibt als Wiederherstellungsweg aktiv.',
    },
};
export default signin;
