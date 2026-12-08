import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: '{organization} einrichten',
    welcome: 'Willkommen bei Messora',
    welcomeBody:
        'Nur ein paar Schritte, dann ist Ihr Workspace bereit. Jeder Schritt kann übersprungen und später in den Einstellungen geändert werden.',
    start: 'Starten',
    stepOf: 'Schritt {current} von {total}',
    exit: 'Später abschließen',
    saveAndContinue: 'Speichern und weiter',
    steps: {
        organization: 'Organisation',
        industry: 'Branche',
        language: 'Sprache',
        region: 'Datum und Uhrzeit',
        email: 'E-Mail',
        whatsapp: 'WhatsApp',
        security: 'Sicherheit',
        team: 'Team',
    },
    industry: {
        title: 'Ihre Branche',
        body: 'Wählen Sie Ihre Branche: Wir schlagen passende Beispielvorlagen, Automatisierungen und Tipps vor.',
    },
    whatsappMethod: {
        techProvider: 'Mit Meta verbinden (empfohlen)',
        techProviderHint:
            'Melden Sie sich mit Facebook an und wählen oder erstellen Sie Ihr WhatsApp Business-Konto: Kein Token muss kopiert werden.',
        ownApp: 'Meine eigene Meta-App',
        ownAppHint:
            'Verwenden Sie die App, den Systembenutzer und das Token, die Sie selbst in Meta eingerichtet haben.',
        inProgress: 'Eine Verbindung mit Meta läuft: {name}.',
    },
    organization: {
        title: 'Ihre Organisation',
        body: 'Name und Logo erscheinen im Panel und auf der Anmeldeseite.',
    },
    language: {
        title: 'Sprache',
        body: 'Die Sprache des Panels für Sie und die Standardsprache für Ihr Team.',
    },
    region: {
        title: 'Datum und Uhrzeit',
        body: 'Wie Datum und Uhrzeit im gesamten Panel angezeigt werden.',
    },
    email: {
        title: 'Ausgehende E-Mail',
        body: 'Verbinden Sie einen SMTP-Server, um Einladungen und Links zum Zurücksetzen des Passworts zu senden.',
    },
    whatsapp: {
        title: 'WhatsApp verbinden',
        body: 'Fügen Sie Ihr WhatsApp Business-Konto von Meta hinzu. Sie benötigen die WABA-ID und ein dauerhaftes Zugriffstoken.',
        connected: '{name} ist verbunden.',
        openChannels: 'Konto verbinden',
        later: 'Sie können Konten jederzeit unter „Kanäle“ verbinden.',
        name: 'Kontoname',
        namePlaceholder: 'Acme WhatsApp',
        wabaId: 'WhatsApp Business-Konto-ID',
        appId: 'App-ID',
        accessToken: 'Dauerhaftes Zugriffstoken',
        appSecret: 'App-Secret',
        appSecretHint:
            'Prüft die Signatur jedes Webhooks, den Ihre App sendet. Erforderlich.',
        connect: 'Verbinden',
        connecting: 'Verbinden …',
        guide: 'Wo finde ich diese Angaben?',
    },
    security: {
        title: 'Zwei-Faktor-Authentifizierung',
        body: 'Legen Sie fest, welche Rollen ihre Anmeldung mit einer Authenticator-App schützen müssen.',
        recommendation: 'Empfohlen für Inhaber und Admins.',
    },
    team: {
        title: 'Team einladen',
        body: 'Laden Sie Personen jetzt oder später unter „Benutzer“ ein.',
        email: 'E-Mail-Adresse',
        role: 'Rolle',
        addAnother: 'Weitere Person hinzufügen',
        invite: 'Einladungen senden',
        invited: '{count} Einladung gesendet|{count} Einladungen gesendet',
        linkHint:
            'E-Mail ist ausgeschaltet. Kopieren Sie daher jeden Einladungslink und senden Sie ihn selbst:',
        sentByEmail: 'Einladung per E-Mail gesendet',
        failed: 'Nicht gesendet',
        copyLink: 'Link kopieren',
    },
    done: {
        title: 'Alles bereit',
        body: 'Ihr Workspace ist bereit. Das sind die nächsten Schritte:',
        next: {
            import: 'Kontakte importieren',
            template: 'Nachrichtenvorlagen synchronisieren',
            automation: 'Begrüßungsautomatisierung erstellen',
            guide: 'Vorschläge für Ihre Branche ansehen',
        },
        open: 'Panel öffnen',
    },
};
export default wizard;
