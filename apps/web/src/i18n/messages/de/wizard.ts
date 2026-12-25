import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: '{organization} einrichten',
    stepOf: 'Schritt {current} von {total}',
    stepDone: 'erledigt',
    skip: 'Vorerst überspringen',
    finish: 'Fertigstellen',
    exit: 'Später abschließen',
    steps: {
        industry: 'Branche',
        email: 'E-Mail',
        whatsapp: 'WhatsApp',
        team: 'Team',
    },
    industry: {
        title: 'Ihre Branche',
        bodyConnected:
            'Wir reichen passende Nachrichtenvorlagen bei Meta zur Prüfung ein. Kein Kunde erhält eine, bevor Sie sie senden. Namen, Orte und Produkte darin sind Beispiele.',
        body: 'Wir legen dafür einige fertige Nachrichtenvorlagen an. Nichts wird verschickt, bevor Sie es selbst senden.',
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
    email: {
        title: 'Ausgehende E-Mail',
        body: 'Verbinden Sie einen SMTP-Server, um Einladungen und Links zum Zurücksetzen des Passworts zu senden.',
    },
    whatsapp: {
        bodyMeta:
            'Melden Sie sich mit Facebook an, wählen Sie Ihre Nummer und geben Sie den erhaltenen Code ein. Das dauert wenige Minuten.',
        titleConnected: 'Ihre WhatsApp-Nummer ist verbunden',
        title: 'Ihre WhatsApp-Nummer verbinden',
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
    team: {
        title: 'Team einladen',
        body: 'Die Einladung kommt per E-Mail. Sie können auch fertigstellen, ohne jetzt jemanden einzuladen.',
        email: 'E-Mail-Adresse',
        role: 'Rolle',
        addAnother: 'Weitere Person hinzufügen',
        invited: '{count} Einladung gesendet|{count} Einladungen gesendet',
        linkHint:
            'E-Mail ist ausgeschaltet. Kopieren Sie daher jeden Einladungslink und senden Sie ihn selbst:',
        inviteAndFinish: 'Einladen und fertigstellen',
        copyLink: 'Link kopieren',
    },
};
export default wizard;
