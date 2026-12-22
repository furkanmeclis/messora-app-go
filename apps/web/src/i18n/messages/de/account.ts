import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Profil',
        description: 'Wie Ihr Team Sie sieht.',
        personalDetails: 'Persönliche Angaben',
        signedInAs: 'Angemeldet als {email} ({role}).',
        name: 'Name',
        timezone: 'Zeitzone',
        language: 'Sprache',
        saved: 'Profil gespeichert.',
        email: 'E-Mail-Adresse',
        emailHint: 'Ihre Anmeldeadresse in jedem Workspace.',
        regional: 'Sprache und Region',
        regionalHint:
            'Datums- und Zeitangaben im gesamten Panel richten sich danach.',
        localTime: 'Ihre Ortszeit: {time}',
        country: 'Ihre Region',
        countryPlaceholder: 'Land wählen',
        countryHint:
            'Schlägt Sprache und Zeitzone vor und bestimmt, welche rechtlichen Hinweise Sie sehen. Die Abrechnung folgt der Region des Unternehmens.',
        useRegionDefaults:
            'Auch {language} und die Zeit von {timezone} verwenden?',
        useRegionDefaultsAction: 'Übernehmen',
        memberSince: 'Mitglied seit {date}',
        lastSignIn: 'Letzte Anmeldung {date}',
        twoFactorOn: 'Zwei-Faktor aktiv',
        twoFactorOff: 'Zwei-Faktor inaktiv',
        overview: 'Ihr Konto',
        permissions: '1 Berechtigung|{count} Berechtigungen',
        quickLinks: 'Verknüpfungen',
        changePassword: 'Passwort ändern',
        manageTwoFactor: 'Zwei-Faktor-Authentifizierung',
        manageSessions: 'Angemeldete Geräte',
        personalTheme: 'Ihr Farbschema',
        personalThemeHint: 'Nur für Sie, auf diesem Gerät.',
        keyboardHint: 'Drücken Sie überall ?, um die Tastenkürzel anzuzeigen.',
    },
    emailChange: {
        open: 'E-Mail-Adresse ändern',
        title: 'E-Mail-Adresse ändern',
        description:
            'Sie melden sich in jedem Workspace mit {current} an. Wir senden einen Bestätigungslink an die neue Adresse; die Änderung gilt, sobald Sie ihn öffnen.',
        newEmail: 'Neue E-Mail-Adresse',
        submit: 'Bestätigungslink senden',
        sent: 'Prüfen Sie {email}: Öffnen Sie dort den Link, um die Änderung zu bestätigen.',
    },
    security: {
        title: 'Sicherheit',
        description:
            'Passwort, Zwei-Faktor-Authentifizierung und aktive Sitzungen.',
        mfaRequiredTitle: 'Zwei-Faktor-Authentifizierung ist erforderlich',
        mfaRequiredBody:
            'Ihre Rolle erfordert eine Authenticator-App. Richten Sie sie unten ein, um zum Panel zu gelangen.',
        score: 'Kontoschutz',
        scoreLevels: {
            strong: 'Stark',
            fair: 'Mittel',
            weak: 'Handlungsbedarf',
        },
        checks: {
            twoFactor: 'Zwei-Faktor-Authentifizierung ist aktiviert',
            twoFactorOff: 'Zwei-Faktor-Authentifizierung aktivieren',
            recovery: 'Wiederherstellungscodes sind vorhanden',
            sessions: 'Nur dieses Gerät ist angemeldet',
            sessionsMany: '{count} Geräte sind angemeldet',
        },
    },
    password: {
        title: 'Passwort',
        description: 'Eine Änderung meldet Sie überall sonst ab.',
        current: 'Aktuelles Passwort',
        new: 'Neues Passwort',
        newHint: 'Mindestens 12 Zeichen.',
        show: 'Passwort anzeigen',
        hide: 'Passwort verbergen',
        strength: {
            weak: 'Schwach',
            fair: 'Mittel',
            good: 'Gut',
            strong: 'Stark',
        },
        submit: 'Passwort ändern',
        changed: 'Passwort geändert. Andere Sitzungen wurden abgemeldet.',
    },
    sessions: {
        title: 'Geräte und Sitzungen',
        description:
            'Die Messora-App auf Ihren Smartphones und Tablets sowie die Browser, die bei Ihrem Konto angemeldet sind.',
        browsers: 'Browser',
        thisDevice: 'Dieses Gerät',
        unknownAddress: 'Unbekannte Adresse',
        lastActive: '{ip} · zuletzt aktiv {time}',
        signOut: 'Abmelden',
        signOutOthers: 'Alle anderen Sitzungen abmelden',
        unknownDevice: 'Unbekanntes Gerät',
        browser: 'Browser',
        browserOn: '{browser} unter {os}',
        ended: 'Sitzung beendet.',
        othersEnded: 'Alle anderen Sitzungen wurden abgemeldet.',
    },
    devices: {
        title: 'Mobile App',
        app: 'Messora-App {version}',
        platform: {
            android: 'Android',
            ios: 'iOS',
        },
        unnamed: 'Smartphone oder Tablet',
        push: 'Benachrichtigungen an',
        lastActive: 'Zuletzt aktiv {time}',
        signOut: 'Abmelden',
        confirmTitle: '{name} abmelden?',
        confirmBody:
            'Die App auf diesem Gerät wird sofort abgemeldet und erhält keine Benachrichtigungen mehr. Für eine erneute Anmeldung ist Ihr Passwort nötig.',
        ended: 'Das Gerät wurde abgemeldet.',
    },
    twoFactor: {
        title: 'Zwei-Faktor-Authentifizierung',
        description:
            'Bei der Anmeldung wird zusätzlich ein Code aus einer Authenticator-App wie 1Password, Google Authenticator oder Aegis abgefragt.',
        on: 'An',
        off: 'Aus',
        qrAlt: 'QR-Code für Ihre Authenticator-App',
        scan: 'Scannen Sie den QR-Code oder geben Sie diesen Schlüssel manuell ein:',
        code: 'Code aus der App',
        turnOn: 'Aktivieren',
        turnOff: 'Deaktivieren',
        setUpNow: 'Jetzt einrichten',
        newCodes: 'Neue Wiederherstellungscodes',
        turnedOff: 'Die Zwei-Faktor-Authentifizierung wurde deaktiviert.',
        recoveryIntro:
            'Bewahren Sie diese Wiederherstellungscodes sicher auf. Jeder funktioniert einmal, falls Sie Ihr Smartphone verlieren.',
        recoveryWarning: 'Sie werden nicht erneut angezeigt.',
        recoveryCopied: 'Wiederherstellungscodes kopiert',
        savedThem: 'Ich habe sie gespeichert',
    },
    reauth: {
        title: 'Bestätigen Sie, dass Sie es sind',
        description:
            'Diese Aktion erfordert eine erneute Bestätigung. Sie bleibt 10 Minuten gültig.',
        password: 'Passwort',
        code: '…oder Authenticator-Code',
        confirm: 'Bestätigen',
    },
    deletion: {
        title: 'Konto löschen',
        intro: 'Ihr Konto wird {days} Tage nach Ihrer Anfrage gelöscht. Bis dahin hebt eine erneute Anmeldung die Löschung auf. Danach lässt sie sich nicht rückgängig machen.',
        cancelled:
            'Sie haben sich am {date} erneut angemeldet, daher wurde die Löschung Ihres Kontos aufgehoben. Ihr Konto bleibt unverändert.',
        whatSessions: 'Sie werden sofort auf allen Geräten abgemeldet.',
        whatErase:
            'Nach {days} Tagen werden Ihr Profil, Ihre Anmeldemethoden, Passkeys, Geräte, Benachrichtigungseinstellungen und die von Ihnen erstellten API-Schlüssel gelöscht.',
        whatWorkspaces:
            'Arbeitsbereiche, die Sie mit einem weiteren Inhaber teilen, laufen ohne Sie weiter. Für einen Arbeitsbereich, dessen alleiniger Inhaber Sie sind, entscheiden Sie: an ein anderes Mitglied übergeben oder mit Ihrem Konto löschen.',
        whatKept:
            'Gesetzlich vorgeschriebene Rechnungen und andere Abrechnungsunterlagen bleiben ohne Ihre Kontaktdaten erhalten. Audit-Einträge behalten nur eine anonyme ID. Sicherungen werden innerhalb von {backupDays} Tagen überschrieben.',
        button: 'Mein Konto löschen…',
        notAllowed:
            'Plattform-Administratoren können ihr Konto hier nicht löschen. Bitten Sie zuerst einen anderen Administrator, Ihren Administratorzugang zu entfernen.',
        dialogTitle: 'Ihr Konto löschen?',
        dialogDescription:
            'Bestätigen Sie mit Ihrem Passwort. Innerhalb von {days} Tagen können Sie durch eine erneute Anmeldung abbrechen.',
        workspaces: 'Ihre Arbeitsbereiche',
        workspacesHint:
            'Legen Sie fest, was mit jedem Arbeitsbereich geschieht, dessen alleiniger Inhaber Sie sind.',
        actions: {
            leave: 'Verlassen',
            transfer: 'Übergeben',
            delete: 'Arbeitsbereich löschen',
        },
        actionHints: {
            leave: 'Sie verlassen diesen Arbeitsbereich; er läuft mit den anderen Inhabern weiter.',
            transfer:
                'Das gewählte Mitglied wird sofort Inhaber. Das bleibt auch, wenn Sie die Löschung abbrechen.',
            delete: 'Wird mit Ihrem Konto gelöscht: WhatsApp-Nummern werden getrennt, Kampagnen und Automationen stoppen, das Abonnement endet und die Daten des Arbeitsbereichs werden gelöscht.',
        },
        newOwner: 'Neuer Inhaber',
        password: 'Passwort',
        code: 'Authenticator- oder Wiederherstellungscode',
        codeHint:
            'Für Ihr Konto ist die Zwei-Faktor-Authentifizierung aktiviert.',
        reason: 'Warum gehen Sie? (optional)',
        confirm:
            'Mir ist bewusst, dass mein Konto in {days} Tagen endgültig gelöscht wird, sofern ich mich nicht vorher erneut anmelde.',
        confirmWithWorkspaces:
            'Mir ist bewusst, dass mein Konto und die Arbeitsbereiche {workspaces} in {days} Tagen endgültig gelöscht werden, sofern ich mich nicht vorher erneut anmelde.',
        submit: 'Mein Konto löschen',
        wrongPassword: 'Das Passwort ist falsch.',
    },
};
export default account;
