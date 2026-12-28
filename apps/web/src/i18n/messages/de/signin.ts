import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub, Google and Apple. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Passkey verwenden',
        signingIn: 'Anmeldung läuft…',
        or: 'oder',
        unsupported: 'Dieser Browser unterstützt keine Passkeys.',
        cancelled:
            'Die Passkey-Abfrage wurde geschlossen. Versuchen Sie es erneut.',
        failed: 'Dieser Passkey konnte nicht bestätigt werden. Versuchen Sie es erneut oder verwenden Sie Ihr Passwort.',
    },
    oauth: {
        continueWith: 'Weiter mit {provider}',
        signupWith: 'Mit {provider} registrieren',
        appleContinue: 'Mit Apple fortfahren',
        appleSignup: 'Mit Apple anmelden',
        moveOn: 'Weiter',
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
            OAUTH_RELAY_NO_ACCOUNT:
                'Apple verbirgt Ihre E-Mail-Adresse. Messora kann daher das zugehörige Konto oder die Einladung nicht finden. Melden Sie sich mit der Adresse an, an die Ihre Einladung ging, und verknüpfen Sie Apple dann unter Konto → Sicherheit.',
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
        relayNotice:
            'Apple verbirgt Ihre eigene Adresse: Nachrichten an diese Adresse werden an Sie weitergeleitet. Wenn Sie bereits ein Konto oder eine Einladung unter einer anderen Adresse haben, melden Sie sich damit an und verknüpfen Sie Apple unter Konto → Sicherheit.',
    },
    offer: {
        title: 'Nächstes Mal ohne Passwort',
        body: 'Fügen Sie auf diesem Gerät einen Passkey hinzu: Fingerabdruck, Gesicht oder Geräte-PIN genügen, ohne Passwort und ohne Code.',
        add: 'Passkey hinzufügen',
        later: 'Nicht jetzt',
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
        addHint:
            'Nach dem Code fragt der Browser nach Fingerabdruck, Gesicht oder PIN.',
        addedBody:
            'Beim nächsten Mal können Sie sich mit „{name}“ ohne Passwort und Code anmelden.',
        removedBody: '„{name}“ kann nicht mehr zur Anmeldung verwendet werden.',
        cancelled: 'Das Browserfenster wurde geschlossen oder ist abgelaufen.',
    },
    linked: {
        title: 'Verknüpfte Konten',
        description:
            'Mit GitHub, Google oder Apple anmelden. Verknüpfen und Aufheben erfordern eine erneute Bestätigung.',
        link: 'Verknüpfen',
        unlink: 'Verknüpfung aufheben',
        unlinkTitle: 'Verknüpfung mit {provider} aufheben?',
        unlinkBody:
            'Sie können sich damit nicht mehr anmelden. Ihr Passwort funktioniert weiterhin.',
        linkedAs: 'Verknüpft als {email}',
        relay: 'Apple verbirgt Ihre Adresse und leitet Nachrichten an diese Adresse an Sie weiter.',
        relayOff:
            'Sie haben die Weiterleitung für diese Adresse bei Apple ausgeschaltet: Nachrichten an sie erreichen Sie nicht.',
        notLinked: 'Nicht verknüpft',
        linkedDone: '{provider}-Konto verknüpft.',
        unlinked: 'Verknüpfung mit {provider}-Konto aufgehoben.',
    },
    admin: {
        nav: 'Anmeldemethoden',
        accountNav: 'Mein Konto',
        title: 'Anmeldemethoden',
        description:
            'Anmeldung mit GitHub, Google und Apple für die Mitarbeitenden der Unternehmen. Jede Methode ist aus, bis Sie ihre Angaben hinzufügen und sie einschalten.',
        allowSignup: 'Registrierung mit GitHub, Google oder Apple erlauben',
        allowSignupHint:
            'Eine Person ohne Konto kann die Registrierung über einen Anbieter starten (dessen bestätigte Adresse wird verwendet).',
        emailCode: 'E-Mail-Code auf neuen Geräten',
        emailCodeHint:
            'Personen ohne Zwei-Faktor-Authentifizierung geben auf einem unbekannten Gerät nach dem Passwort einen Code aus einer E-Mail ein. Senden Sie vor dem Einschalten eine Test-E-Mail aus den Plattformeinstellungen.',
        mailMissing:
            'Der E-Mail-Versand der Plattform ist nicht eingerichtet, daher lässt sich dies nicht einschalten.',
        olderApps: 'Ältere App-Versionen zulassen',
        olderAppsHint:
            'Versionen vor {version} kennen den Code-Schritt nicht und melden sich vorerst ohne ihn an. Schalten Sie dies aus, sobald {version} in den Stores ist, oder setzen Sie die Mindestversion der App auf {version}.',
        olderOpen:
            'Ältere Versionen, die sich derzeit ohne Code anmelden können: {platforms}',
        olderClosed:
            'Derzeit kann sich keine ältere Version ohne Code anmelden.',
        appPasskeys: 'Passkeys in der mobilen App',
        appPasskeysHint:
            'Beim Einschalten prüft der Server die beiden Zuordnungsdateien auf der Hauptdomain.',
        appPasskeysMissing:
            'Legen Sie zuerst die Kennungen der App auf dem Server fest. Es fehlt: {missing}',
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
        apple: {
            keySet: 'Privater Schlüssel gespeichert – fügen Sie einen neuen ein, um ihn zu ersetzen',
            keyUnset: 'Privater Schlüssel nicht festgelegt',
            servicesId: 'Services-ID',
            teamId: 'Team-ID',
            keyId: 'Schlüssel-ID (Key ID)',
            key: 'Privater Schlüssel (.p8)',
            keyHint:
                'Fügen Sie den gesamten Inhalt der .p8-Datei ein. Apple lässt sie nur einmal herunterladen; Messora speichert sie verschlüsselt und zeigt sie nicht wieder an.',
            returnUrl: 'Return URL',
            returnUrlHint:
                'Hinterlegen Sie sie bei der Services-ID, mit {domain} als Domain.',
            notificationUrl: 'Endpunkt für Mitteilungen',
            notificationHint:
                'Hinterlegen Sie ihn bei der primären App-ID (Server-to-Server Notification Endpoint). Apple meldet dort, wenn jemand die Verbindung beendet.',
            bundleId: 'iOS-Bundle-ID',
            bundleHint:
                'Ohne sie bietet die iOS-App keine Anmeldung mit Apple an und wegen der App-Store-Regeln auch keine mit Google.',
            test: 'Schlüssel testen',
            notSigned:
                'Der gespeicherte Schlüssel kann nicht signieren. Fügen Sie die .p8-Datei erneut ein.',
            removeKey: 'Schlüssel entfernen',
            check: {
                accepted: 'Apple akzeptiert den Schlüssel für {id}.',
                refused:
                    'Apple lehnt den Schlüssel für {id} ab. Prüfen Sie die Kennungen und ob der Schlüssel für „Sign in with Apple“ und diese App gilt.',
                unknown:
                    'Apple hat für {id} nicht geantwortet. Versuchen Sie es später erneut.',
            },
        },
        accountTitle: 'Mein Konto',
        accountDescription:
            'Ihre Angaben, das Aussehen des Panels und wie Sie sich hier anmelden.',
        accountProfile: 'Meine Angaben',
        accountName: 'Name',
        accountEmail: 'E-Mail',
        accountMfa: 'Zwei-Faktor-Authentifizierung',
        accountSessionEnds: 'Diese Sitzung endet',
        accountAppearance: 'Sprache und Darstellung',
        accountAppearanceHint:
            'Gilt sofort nach der Auswahl, nur in diesem Browser.',
    },
};
export default signin;
