import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Bereiche der Einstellungen',
    jump: 'Zu einer Einstellungsseite',
    groups: {
        workspace: 'Workspace',
        channels: 'Kanäle',
        messaging: 'Nachrichten',
        ai: 'KI',
        developer: 'Entwickler',
        email: 'E-Mail',
        security: 'Sicherheit',
        notifications: 'Benachrichtigungen',
    },
    items: {
        approvals: 'Freigaben',
        iys: 'İYS',
        general: 'Allgemein',
        regional: 'Sprache und Zeit',
        team: 'Team und Rollen',
        plan: 'Tarif und Nutzung',
        billing: 'Abrechnung',
        referrals: 'Empfehlungen',
        meta: 'WhatsApp-Verbindung',
        'phone-numbers': 'Nummern',
        'meta-rates': 'Meta-Preise',
        consent: 'Einwilligung und Abmeldung',
        'campaign-protection': 'Kampagnenschutz',
        'quiet-hours': 'Ruhezeiten',
        'template-defaults': 'Vorlagen-Standards',
        library: 'Medienbibliothek',
        'quick-replies': 'Schnellantworten',
        'ai-settings': 'KI-Einstellungen',
        'ai-profiles': 'KI-Profile',
        'ai-providers': 'Anbieter',
        'ai-models': 'Modelle',
        'ai-usage': 'Nutzung',
        'api-keys': 'API-Schlüssel',
        webhooks: 'Webhooks',
        mcp: 'Verbundene Apps (MCP)',
        'api-docs': 'API-Referenz',
        email: 'E-Mail-Server',
        security: 'Zwei-Faktor und Sitzungen',
        'audit-log': 'Audit-Log',
        privacy: 'Daten und Datenschutz',
        notifications: 'Standard-Benachrichtigungen',
    },
    pages: {
        approvals: {
            title: 'Freigaben',
            description:
                'Vorlagenanfragen, die auf einen Inhaber oder Admin warten.',
        },
        iys: {
            title: 'İYS',
            description:
                'Das türkische Nachrichtenverwaltungssystem: Einwilligungsprüfungen und Widerspruchsmeldungen für türkische (+90) Nummern.',
        },
        mcp: {
            title: 'Verbundene Apps',
            description:
                'KI-Clients wie Claude, ChatGPT und Cursor, die in diesem Workspace in Ihrem Namen arbeiten.',
        },
        general: {
            title: 'Allgemein',
            description: 'Name und Logo Ihrer Organisation.',
        },
        regional: {
            title: 'Sprache und Zeit',
            description:
                'Standards für neue Mitglieder: Sprache, Zeitzone, Datums- und Zeitformate.',
        },
        security: {
            title: 'Zwei-Faktor und Sitzungen',
            description:
                'Welche Rollen die Zwei-Faktor-Authentifizierung nutzen müssen und wie lange eine Sitzung dauert.',
        },
        plan: {
            title: 'Tarif und Nutzung',
            description:
                'Was Ihr Tarif enthält und wie viel davon genutzt ist.',
        },
        billing: {
            title: 'Abrechnung',
            description:
                'Abonnement, Zahlungen, Rechnungen und das Nachrichten-Guthaben.',
        },
        meta: {
            title: 'WhatsApp-Verbindung',
            description:
                'Wie sich Messora für Ihre WhatsApp-Nummern mit Meta verbindet.',
        },
        'meta-rates': {
            title: 'Meta-Preise',
            description:
                'Die Preisliste von Meta pro Nachricht, die für Kostenschätzungen verwendet wird.',
        },
        consent: {
            title: 'Einwilligung und Abmeldung',
            description:
                'Stopp- und Wiederaufnahmewörter, Bestätigungen und der Umgang mit unbekannter Einwilligung.',
        },
        'campaign-protection': {
            title: 'Kampagnenschutz',
            description:
                'Wann eine laufende Kampagne sich selbst pausiert, um Ihre Nummer zu schützen.',
        },
        'quiet-hours': {
            title: 'Ruhezeiten',
            description:
                'Zeiten, in denen Kampagnen und Automatisierungen ihre Nachrichten bis zum Morgen zurückhalten.',
        },
        'template-defaults': {
            title: 'Vorlagen-Standards',
            description:
                'Womit eine neue Vorlage im Vorlagen-Editor beginnt: Sprache, Kategorie und Fußzeile.',
        },
        library: {
            title: 'Medienbibliothek',
            description:
                'Ob neue Uploads standardmäßig mit dem ganzen Team geteilt werden.',
        },
        'quick-replies': {
            title: 'Schnellantworten',
            description:
                'Gespeicherte Antworten, die das ganze Team im Posteingang mit "/" einfügt.',
        },
        ai: {
            title: 'KI',
            description:
                'Wie KI in Ihrem Workspace funktioniert: Standards, Anbieter, Modelle und Nutzung.',
        },
        email: {
            title: 'E-Mail',
            description:
                'Der Absender der E-Mails Ihres Workspace und Ihr eigener SMTP-Server.',
        },
        referrals: {
            title: 'Empfehlungen',
            description:
                'Laden Sie Unternehmen mit Ihrem Link ein und erhalten Sie Prämien, wenn sie zahlen.',
        },
        privacy: {
            title: 'Daten und Datenschutz',
            description:
                'Anträge auf Export, Anonymisierung oder Löschung aller Daten Ihres Unternehmens.',
        },
        notifications: {
            title: 'Standard-Benachrichtigungen',
            description:
                'Was Mitglieder dieses Workspace standardmäßig erhalten; jede Person kann es in ihrem Konto ändern.',
            body: 'Benachrichtigungen werden pro Person eingestellt: Jedes Mitglied wählt sie im eigenen Konto.',
            open: 'Meine Benachrichtigungseinstellungen öffnen',
        },
    },
    unsavedTitle: 'Ohne Speichern verlassen?',
    unsavedBody: 'Änderungen auf dieser Seite sind noch nicht gespeichert.',
    leave: 'Verlassen',
    stay: 'Bleiben',
};
export default settingsNav;
