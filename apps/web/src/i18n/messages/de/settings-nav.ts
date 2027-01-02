import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Bereiche der Einstellungen',
    jump: 'Zu einer Einstellungsseite',
    groups: {
        company: 'Unternehmen',
        plan: 'Tarif und Zahlung',
        whatsapp: 'WhatsApp',
        messaging: 'Nachrichten',
        ai: 'Ora',
        integrations: 'Integrationen',
        records: 'Protokolle und Daten',
    },
    items: {
        approvals: 'Freigaben',
        iys: 'İYS',
        general: 'Unternehmenseinstellungen',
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
        'auto-replies': 'Automatische Antworten',
        'template-defaults': 'Vorlagen-Standards',
        'quick-replies': 'Schnellantworten',
        'ai-settings': 'Ora-Einstellungen des Unternehmens',
        'ai-usage': 'Nutzung',
        'api-keys': 'API-Schlüssel',
        webhooks: 'Webhooks',
        mcp: 'Verbundene Apps (MCP)',
        email: 'E-Mail-Server',
        'audit-log': 'Audit-Log',
        'failed-jobs': 'Fehlgeschlagene Aufgaben',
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
            title: 'Unternehmenseinstellungen',
            description:
                'Firmenname und Logo, Sprache und Zeit, Anmelderegeln.',
        },
        plan: {
            title: 'Tarif und Nutzung',
            description:
                'Was Ihr Tarif enthält und wie viel davon genutzt ist.',
        },
        billing: {
            title: 'Abrechnung',
            description:
                'Abonnement, Proforma-Rechnungen, Zahlungen und Rechnungen.',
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
                'Wer Marketing-Nachrichten erhält, wie Kunden sich abmelden und wieder anmelden.',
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
        'auto-replies': {
            title: 'Automatische Antworten',
            description:
                'Wie automatische Begrüßungs- und Abwesenheitsnachrichten von Kunden erkannt werden und was damit geschieht.',
        },
        'template-defaults': {
            title: 'Vorlagen-Standards',
            description:
                'Womit eine neue Vorlage im Vorlagen-Editor beginnt: Sprache, Kategorie und Fußzeile.',
        },
        'quick-replies': {
            title: 'Schnellantworten',
            description:
                'Gespeicherte Antworten, die das ganze Team im Posteingang mit "/" einfügt.',
        },
        ai: {
            title: 'Ora',
            description:
                'Schalten Sie Ora ein, legen Sie Grenzen fest und verfolgen Sie die verbrauchten Credits.',
        },
        'ai-usage': {
            title: 'Ora-Nutzung',
            description:
                'Verbrauchte Ora-Credits: nach Tag, Zweck und Kampagne.',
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
        'failed-jobs': {
            title: 'Fehlgeschlagene Aufgaben',
            description:
                'Hintergrundaufgaben, die nach mehreren Versuchen nicht fertig wurden. Wiederholen oder löschen Sie sie.',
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
    leave: 'Ohne Speichern verlassen',
    stay: 'Auf der Seite bleiben',
};
export default settingsNav;
