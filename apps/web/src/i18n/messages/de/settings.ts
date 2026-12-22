import type { Messages } from '../en';

const settings: Messages['settings'] = {
    title: 'Einstellungen',
    description: 'Workspace-weite Konfiguration.',
    tabs: {
        general: 'Allgemein',
        email: 'E-Mail',
        security: 'Sicherheit',
        webhooks: 'Webhooks',
        metaRates: 'Meta-Preisliste',
    },
    metaRates: {
        managedByPlatform:
            'Messora hält die Meta-Preisliste für jeden Workspace aktuell; daraus werden die Nachrichtenkosten berechnet.',
        title: 'Meta-Preisliste',
        description:
            'Meta veröffentlicht seine Preise pro Nachricht nur als Preisliste, nicht über eine API. Importieren Sie sie hier, damit jede kostenpflichtige Nachricht in der Währung Ihres Kontos berechnet wird; die täglichen Summen von Meta werden zum Vergleich separat abgerufen.',
        descriptionReadOnly:
            'Meta veröffentlicht seine Preise pro Nachricht nur als Preisliste, nicht über eine API. Jede kostenpflichtige Nachricht wird danach in der Währung Ihres Kontos berechnet; die täglichen Summen von Meta werden zum Vergleich separat abgerufen.',
        hint: 'CSV-Datei, höchstens 2 MB. Zeilen ersetzen frühere mit gleicher Währung, gleichem Markt, gleicher Kategorie, Stufe und gleichem Datum.',
        format: 'Dateiformat',
        formatHelp:
            'Spalten: market, countries (ISO-Codes, getrennt durch Leerzeichen oder ;), category (marketing, utility, authentication, authentication-international, service), price, currency, effective_from (JJJJ-MM-TT), optional tier_lower und tier_upper (Nachrichtennummer innerhalb des Monats) und source. Übernehmen Sie die Preise aus der veröffentlichten Meta-Preisliste; die Werte unten sind Platzhalter.',
        imported: '{rates} Preise für {markets} Länder importiert.',
        importFailed: 'Die Preisliste wurde nicht importiert.',
        empty: 'Noch keine Preise. Solange keine Preisliste importiert ist, werden keine Nachrichtenkosten berechnet.',
        market: 'Markt',
        category: 'Kategorie',
        price: 'Preis pro Nachricht',
        tier: 'Monatliche Stufe',
        validity: 'Gültig',
        since: 'ab {from}',
        between: '{from} – {to}',
        importedAt: 'Importiert',
    },
    logo: {
        title: 'Logo',
        hint: 'PNG, JPEG, WebP oder SVG, bis 2 MB. Wird in der Seitenleiste und auf der Anmeldeseite angezeigt.',
        uploaded: 'Logo aktualisiert',
        removed: 'Logo entfernt',
        remove: 'Logo entfernen',
    },
    region: {
        title: 'Region des Unternehmens',
        description:
            'Das Land, in dem Ihr Unternehmen registriert ist. Es bestimmt Währung und Steuer Ihrer Rechnungen; Sprache und Zeitzone Ihres Teams bleiben davon getrennt.',
        country: 'Land',
        billingTry:
            'Abrechnung: türkische Lira mit {tax}, per Karte über PayTR oder per Überweisung.',
        billingUsd: 'Abrechnung: US-Dollar.',
        locked: 'Ihr Unternehmen hat bereits Abrechnungsbelege, daher kann die Region hier nicht mehr geändert werden.',
        contactSupport: 'Messora-Support fragen',
        changeNote:
            'Neue Proformarechnungen verwenden Währung und Steuer der neuen Region.',
        saved: 'Region des Unternehmens gespeichert.',
    },
    general: {
        organization: 'Organisation',
        organizationName: 'Name der Organisation',
        organizationHint:
            'Wird im Panel, in E-Mails und auf der Anmeldeseite angezeigt.',
        readReceipts: 'Lesebestätigungen und Schreibanzeige',
        readReceiptsHint:
            'Teilt WhatsApp-Kunden mit, dass ihre Nachrichten gelesen wurden (blaue Haken) und dass jemand schreibt, sobald die Unterhaltung geöffnet oder beantwortet wird.',
        regional: 'Sprache und Region',
        regionalHint:
            'Standardwerte für neue Benutzer; jede Person kann in ihrem Profil eigene wählen.',
        defaultLocale: 'Standardsprache',
        defaultTimezone: 'Standardzeitzone',
        dateFormat: 'Datumsformat',
        timeFormat: 'Zeitformat',
        timeFormats: {
            '24h': '24 Stunden (14:30)',
            '12h': '12 Stunden (2:30 PM)',
        },
        example: 'Beispiel: {value}',
        saved: 'Einstellungen gespeichert',
    },
    security: {
        twoFactor: 'Zwei-Faktor-Authentifizierung',
        twoFactorHint:
            'Hier ausgewählte Rollen müssen eine Authenticator-App einrichten, bevor sie das Panel nutzen können. Standardmäßig ist niemand verpflichtet.',
        requiredFor: 'Erforderlich für',
        noneRequired: 'Für keine Rolle erforderlich',
        sessions: 'Sitzungen',
        idleHours: 'Abmelden nach Inaktivität (Stunden)',
        lifetimeDays: 'Maximale Sitzungsdauer (Tage)',
        roles: {
            owner: 'Inhaber',
            admin: 'Admin',
            manager: 'Manager',
            agent: 'Agent',
        },
    },
    email: {
        title: 'Ausgehende E-Mails',
        description:
            'Wird für Einladungen, Passwortzurücksetzungen und Automatisierungs-E-Mails verwendet. Ohne diese Einstellung werden Einladungslinks zum Kopieren im Panel angezeigt.',
        managedByEnv:
            'E-Mail ist über SMTP_*-Umgebungsvariablen auf dem Server konfiguriert. Entfernen Sie SMTP_HOST, um sie hier zu verwalten.',
        enabled: 'E-Mail ist aktiviert',
        disabled: 'E-Mail ist deaktiviert',
        host: 'SMTP-Server',
        hostPlaceholder: 'smtp.example.com',
        port: 'Port',
        portHint: 'Leer lassen für den Standard des Sicherheitsmodus.',
        security: 'Sicherheit',
        tls: {
            starttls: 'STARTTLS (Port 587)',
            tls: 'TLS (Port 465)',
            none: 'Keine (nur lokale Testserver)',
        },
        username: 'Benutzername',
        password: 'Passwort',
        passwordKeep: 'Gespeichert – leer lassen, um es beizubehalten',
        from: 'Absender',
        fromPlaceholder: 'Acme <no-reply@acme.com>',
        test: 'Test-E-Mail senden',
        testTo: 'Test senden an',
        testSent: 'Test-E-Mail an {to} gesendet',
        turnOff: 'E-Mail deaktivieren',
        saved: 'E-Mail-Einstellungen gespeichert',
    },
    quietHours: {
        title: 'Ruhezeiten',
        description:
            'Kampagnen- und Automatisierungsnachrichten, die in das Zeitfenster fallen, warten bis zu dessen Ende.',
        enabled:
            'Kampagnen- und Automatisierungsnachrichten während der Ruhezeiten zurückhalten',
        start: 'Beginn',
        end: 'Ende',
        overnight: 'Endet am nächsten Tag.',
        days: 'Tage',
        daysHint:
            'Die Tage, an denen ein Zeitfenster beginnt: 22:00–08:00 am Freitag endet am Samstagmorgen.',
        timeZone: 'Zeitzone',
        timeZoneHint:
            'Ruhezeiten richten sich nach der Zeitzone des Workspace.',
        changeTimeZone: 'Unter Sprache und Zeit ändern',
        status: {
            off: 'Aus',
            active: 'Ruhezeit bis {end}',
            next: 'Nächstes Zeitfenster: {start} – {end}',
            none: 'Kein Zeitfenster in der kommenden Woche',
        },
        whatWaits: 'Was wartet',
        affected:
            'Eine laufende Kampagne pausiert und wird automatisch fortgesetzt, wenn das Zeitfenster endet. Der Sendeschritt einer Automatisierung wird auf das Ende des Zeitfensters verschoben.',
        notAffected:
            'Nicht betroffen: Antworten im Posteingang, Antworten der KI in Unterhaltungen, Einwilligungsbestätigungen und über die API gesendete Nachrichten.',
        saved: 'Ruhezeiten gespeichert',
    },
};
export default settings;
