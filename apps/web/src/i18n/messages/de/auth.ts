import type { Messages } from '../en';

const auth: Messages['auth'] = {
    brokenLink:
        'Der Link ist unvollständig oder beschädigt. Öffnen Sie den vollständigen Link aus der E-Mail.',
    email: 'E-Mail',
    password: 'Passwort',
    newPassword: 'Neues Passwort',
    yourName: 'Ihr Name',
    passwordHint:
        'Mindestens 12 Zeichen. Vermeiden Sie gängige Passwörter und Ihre E-Mail-Adresse.',
    shell: {
        tagline: 'Reden ist der kürzeste Weg zum Verkauf.',
        intro: 'Vertrieb, Support und Kampagnen auf WhatsApp in einem Panel. Die KI arbeitet neben Ihrem Team und übergibt, wenn sie sich nicht sicher ist.',
        chatCustomer: 'Hallo, haben Sie die schwarzen Stiefel in Größe 42?',
        chatReply:
            'Ja! Heute bestellt, morgen versendet. Soll ich Ihnen den Link schicken?',
        aiChip: 'KI hat geantwortet · 2 s',
        conversation: 'Beispiel einer WhatsApp-Unterhaltung',
        value1: 'Alle Chats, Kampagnen und Kontakte an einem Ort',
        value2: 'KI, die antwortet – und übergibt, wenn sie unsicher ist',
        value3: 'Einwilligungsbasierte Kampagnen über die WhatsApp Cloud API',
        privacy: 'Datenschutz',
        terms: 'Bedingungen',
        language: 'Sprache',
        legal: 'Rechtliches',
        home: 'Messora-Startseite',
    },
    passwordField: {
        show: 'Passwort anzeigen',
        hide: 'Passwort ausblenden',
        capsLock: 'Feststelltaste ist aktiviert.',
        strength: 'Stärke: {label}',
        weak: 'schwach',
        fair: 'mittel',
        good: 'gut',
        strong: 'stark',
        tooShort: 'Noch {count} Zeichen|Noch {count} Zeichen',
        tipWeak:
            'Mehr Länge: Ein kurzer Satz ist leicht zu merken und schwer zu erraten.',
        tipPersonal:
            'Es enthält Ihren Namen, Ihre E-Mail oder Ihre Firma und ist damit leicht zu erraten. Fügen Sie andere Wörter hinzu.',
        tipCommon:
            'Es enthält ein sehr häufiges Wort. Fügen Sie andere Wörter hinzu.',
        tipFair:
            'Fast: Ein paar weitere Wörter oder Symbole machen es viel schwerer zu erraten.',
        tipGood: 'Gut. Länger ist noch besser.',
        tipStrong: 'Sehr gutes Passwort.',
    },
    offline:
        'Keine Verbindung, es wurde nichts gesendet. Prüfen Sie Ihr Internet und versuchen Sie es erneut.',
    validation: {
        required: 'Füllen Sie dieses Feld aus.',
        email: 'Geben Sie eine gültige E-Mail-Adresse ein, z. B. name@company.com.',
        passwordMin: 'Verwenden Sie mindestens 12 Zeichen.',
        terms: 'Akzeptieren Sie die Bedingungen, um fortzufahren.',
        code: 'Geben Sie den 6-stelligen Code ein.',
        summary:
            'Prüfen Sie {count} Feld, bevor Sie fortfahren:|Prüfen Sie {count} Felder, bevor Sie fortfahren:',
    },
    slug: {
        required: 'Wählen Sie eine Adresse für Ihr Panel.',
        too_short: 'Verwenden Sie mindestens 3 Zeichen.',
        too_long: 'Verwenden Sie höchstens 30 Zeichen.',
        invalid_chars:
            'Verwenden Sie nur Kleinbuchstaben, Ziffern und Bindestriche.',
        edge_hyphen:
            'Die Adresse darf nicht mit einem Bindestrich beginnen oder enden.',
        double_hyphen: 'Verwenden Sie nur einzelne Bindestriche.',
        reserved: 'Diese Adresse ist reserviert. Versuchen Sie eine andere.',
        taken: 'Diese Adresse wird bereits verwendet.',
        available: 'Verfügbar.',
        checking: 'Wird geprüft …',
    },
    login: {
        title: 'Anmelden',
        titleTenant: 'Bei {name} anmelden',
        description: 'Willkommen zurück bei Messora.',
        descriptionTenant:
            'Willkommen zurück. Melden Sie sich mit Ihrer geschäftlichen E-Mail an.',
        submit: 'Anmelden',
        forgot: 'Passwort vergessen?',
        remember: 'Angemeldet bleiben',
        passwordChanged:
            'Ihr Passwort wurde geändert. Melden Sie sich mit dem neuen an.',
        accountDeleted:
            'Ihr Konto ist zur Löschung vorgemerkt und Sie wurden überall abgemeldet. Melden Sie sich vor dem Datum in der E-Mail erneut an, um die Löschung aufzuheben.',
        expired:
            'Der Anmeldeversuch ist abgelaufen. Bitte melden Sie sich erneut an.',
        joined: 'Sie sind dem Arbeitsbereich beigetreten. Melden Sie sich an, um fortzufahren.',
        verified:
            'Ihre E-Mail-Adresse ist bestätigt. Sie können sich jetzt anmelden.',
        noAccount: 'Neu bei Messora?',
        signup: 'Konto erstellen',
        notVerifiedTitle: 'Bestätigen Sie zuerst Ihre E-Mail-Adresse',
        notVerifiedBody:
            'Öffnen Sie den Link, den wir Ihnen bei der Registrierung geschickt haben, oder fordern Sie einen neuen an.',
        resetRequiredTitle: 'Neues Passwort wählen',
        resetRequiredBody:
            'Zu Ihrer Sicherheit ist ein neues Passwort erforderlich. Wir haben Ihnen einen Link zum Zurücksetzen geschickt; Sie können auch jetzt einen anfordern.',
        resetRequiredLink: 'Passwort zurücksetzen',
    },
    verify: {
        title: 'Zwei-Faktor-Authentifizierung',
        description:
            'Geben Sie den 6-stelligen Code aus Ihrer Authenticator-App ein.',
        recoveryDescription:
            'Geben Sie einen der Wiederherstellungscodes ein, die Sie beim Aktivieren der Zwei-Faktor-Authentifizierung gespeichert haben.',
        recoveryCode: 'Wiederherstellungscode',
        authenticatorCode: 'Authenticator-Code',
        digit: 'Ziffer {n} von {total}',
        submit: 'Bestätigen',
        useApp: 'Stattdessen die Authenticator-App verwenden',
        useRecovery: 'Stattdessen einen Wiederherstellungscode verwenden',
        backToSignIn: 'Mit einem anderen Konto anmelden',
    },
    emailCode: {
        title: 'Prüfen Sie Ihre E-Mails',
        sentTo: 'Dieses Gerät ist neu für Ihr Konto. Wir haben einen 6-stelligen Code an {email} gesendet; er ist 10 Minuten gültig.',
        spam: 'Kein Code angekommen? Sehen Sie im Spam-Ordner nach.',
        notSentTitle: 'Der Code konnte nicht gesendet werden',
        notSent:
            'Derzeit können wir keine E-Mail senden. Senden Sie den Code erneut oder gehen Sie zurück und melden Sie sich anders an.',
        label: 'Code aus der E-Mail',
        submit: 'Anmelden',
        resend: 'Code erneut senden',
        resendIn: 'Erneut senden in {seconds} s',
        resent: 'Wir haben einen neuen Code gesendet. Der vorherige gilt nicht mehr.',
        back: 'Anders anmelden',
    },
    signup: {
        metaTitle: 'Konto erstellen',
        title: 'Mit Messora starten',
        description:
            '14 Tage kostenlos, keine Karte nötig. Ihr Panel ist in einer Minute bereit.',
        name: 'Vollständiger Name',
        email: 'Geschäftliche E-Mail',
        emailHint: 'Hierhin senden wir einen Bestätigungslink.',
        password: 'Passwort',
        company: 'Unternehmensname',
        companyPlaceholder: 'z. B. Easy Trade',
        terms: 'Ich akzeptiere die {terms} und den {privacy}.',
        termsField: 'Nutzungsbedingungen',
        termsLink: 'Nutzungsbedingungen',
        privacyLink: 'Datenschutzhinweis',
        country: 'Land des Unternehmens',
        countryPlaceholder: 'Land wählen',
        countryHint: 'Bestimmt Währung und Steuer Ihrer Rechnungen.',
        countryBillingTry: 'Abrechnung in türkischen Lira, zuzüglich MwSt.',
        countryBillingUsd: 'Abrechnung in US-Dollar.',
        kvkkLink: 'KVKK-Hinweis (personenbezogene Daten in der Türkei)',
        submit: 'Konto erstellen',
        haveAccount: 'Sie haben bereits ein Konto?',
        signin: 'Anmelden',
        soonTitle: 'Die Registrierung ist derzeit geschlossen',
        soonBody:
            'Neue Workspaces können im Moment nicht erstellt werden. Schreiben Sie uns, und wir richten Ihren für Sie ein.',
        soonContact: 'Kontakt aufnehmen',
        soonBack: 'Zurück zur Anmeldung',
    },
    verifyEmail: {
        sentMetaTitle: 'Prüfen Sie Ihre E-Mails',
        sentTitle: 'Prüfen Sie Ihre E-Mails',
        sentBody:
            'Wir haben einen Bestätigungslink an {email} gesendet. Öffnen Sie ihn, um Ihr Konto zu aktivieren.',
        sentBodyGeneric:
            'Wir haben Ihnen einen Bestätigungslink gesendet. Öffnen Sie ihn, um Ihr Konto zu aktivieren.',
        sentHint:
            'Das kann eine Minute dauern. Sehen Sie im Spam-Ordner nach, wenn Sie ihn nicht finden.',
        resend: 'Link erneut senden',
        resendIn: 'Erneut senden in {seconds} s',
        resent: 'Ein neuer Link ist unterwegs.',
        emailLabel: 'E-Mail-Adresse',
        wrongEmail: 'Falsche Adresse? Erneut registrieren',
        metaTitle: 'E-Mail bestätigen',
        successTitle: 'Ihre E-Mail ist bestätigt',
        successBody:
            'Ihr Panel {workspace} ist bereit. Melden Sie sich an, um fortzufahren.',
        successBodyGeneric:
            'Ihr Konto ist bereit. Melden Sie sich an, um fortzufahren.',
        continue: 'Weiter zur Anmeldung',
        expiredTitle: 'Dieser Link ist abgelaufen',
        expiredBody:
            'Bestätigungslinks gelten 24 Stunden. Fordern Sie unten einen neuen an.',
        invalidTitle: 'Dieser Link funktioniert nicht',
        invalidBody:
            'Er wurde möglicherweise bereits verwendet oder unvollständig kopiert. Fordern Sie unten einen neuen an.',
        alreadyTitle: 'Bereits bestätigt',
        alreadyBody:
            'Diese Adresse ist bereits bestätigt. Sie können sich anmelden.',
    },
    invite: {
        code: 'Code (Authenticator-App oder Wiederherstellungscode)',
        metaTitle: 'Einladung annehmen',
        title: 'Messora beitreten',
        titleWorkspace: '{workspace} beitreten',
        invitedAs: 'Sie wurden als {role} eingeladen.',
        invitedBy: '{name} hat Sie eingeladen',
        workspace: 'Workspace',
        role: 'Rolle',
        expires: 'Läuft ab',
        accept: 'Nehmen Sie Ihre Einladung an.',
        incomplete: 'Dieser Einladungslink ist unvollständig.',
        invalidTitle: 'Diese Einladung funktioniert nicht',
        askAdmin: 'Bitten Sie einen Admin um eine neue Einladung.',
        submit: 'Beitreten',
        existingAccount:
            'Sie haben bereits ein Messora-Konto. Geben Sie dessen Passwort ein, um diesem Workspace beizutreten.',
        submitExisting: 'Anmelden und beitreten',
    },
    forgot: {
        metaTitle: 'Passwort zurücksetzen',
        title: 'Passwort zurücksetzen',
        description:
            'Wir senden Ihnen per E-Mail einen Link, um ein neues Passwort zu wählen.',
        submit: 'Link zum Zurücksetzen senden',
        noEmail:
            'E-Mail ist in dieser Installation nicht eingerichtet. Bitten Sie einen Inhaber oder Admin, Ihren Zugang zurückzusetzen.',
        backToSignIn: 'Zurück zur Anmeldung',
        sent: 'Falls für diese Adresse ein Konto existiert, haben wir einen Link zum Zurücksetzen des Passworts gesendet. Prüfen Sie Ihren Posteingang.',
        sentTitle: 'Prüfen Sie Ihren Posteingang',
        sentBody:
            'Falls für {email} ein Konto existiert, ist ein Link zum Zurücksetzen unterwegs. Er gilt 30 Minuten.',
        tryAgain: 'Andere Adresse verwenden',
    },
    reset: {
        title: 'Neues Passwort wählen',
        description: 'Sie werden auf allen Geräten abgemeldet.',
        submit: 'Neues Passwort festlegen',
        expiredTitle: 'Dieser Link zum Zurücksetzen ist abgelaufen',
        expiredBody:
            'Links zum Zurücksetzen gelten eine Stunde und nur einmal. Fordern Sie einen neuen an und verwenden Sie die neueste E-Mail.',
        requestNew: 'Neuen Link anfordern',
    },
    workspace: {
        metaTitle: 'Workspace wählen',
        title: 'Workspace wählen',
        description:
            'Sie sind Mitglied in mehreren Workspaces. Wohin möchten Sie?',
        current: 'Aktuell',
        open: '{name} öffnen',
        role: 'Rolle: {role}',
        unavailableTitle: 'Ein Workspace',
        unavailableBody:
            'Sie sind Mitglied in einem Workspace. Weiter zu Ihrem Panel.',
        continue: 'Weiter zum Panel',
        signOut: 'Abmelden',
    },
    suspended: {
        title: 'Dieser Workspace ist gesperrt',
        body: 'Eine Anmeldung ist derzeit nicht möglich. Wenden Sie sich an den Messora-Support oder den Inhaber des Workspace.',
    },
    confirmEmail: {
        metaTitle: 'Neue Adresse bestätigen',
        title: 'Neue E-Mail-Adresse bestätigen',
        submit: 'Adresse bestätigen',
        successTitle: 'Ihre E-Mail-Adresse wurde geändert',
        successBody: 'Melden Sie sich mit der neuen Adresse erneut an.',
        invalidTitle: 'Dieser Link funktioniert nicht',
        invalidBody:
            'Er ist möglicherweise abgelaufen oder wurde bereits verwendet. Fordern Sie die Änderung erneut in Ihrem Profil an.',
        continue: 'Weiter zur Anmeldung',
    },
};
export default auth;
