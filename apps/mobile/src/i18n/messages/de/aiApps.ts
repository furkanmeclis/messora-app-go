import type { Messages } from '../en';

const aiApps: Messages['aiApps'] = {
    packs: {
        contacts: {
            name: 'Kontakte',
            desc: 'Kontakte suchen, anlegen, ändern und wiederherstellen; ihre Einwilligung ändern; Tags, Gruppen, Segmente, Notizen.',
        },
        inbox: {
            name: 'Posteingang',
            desc: 'Unterhaltungen lesen, beantworten, zuweisen, übergeben und schließen; Entwürfe der KI senden; interne Notizen, Schnellantworten.',
        },
        messaging: {
            name: 'Nachrichten',
            desc: 'WhatsApp-Nachrichten und genehmigte Vorlagen senden.',
        },
        templates: {
            name: 'Vorlagen und Angebote',
            desc: 'Vorlagen auflisten, Vorlagenentwürfe und Angebote erstellen und ändern.',
        },
        campaigns: {
            name: 'Kampagnen',
            desc: 'Kampagnenentwürfe, Prüfung, Testnachrichten, starten und planen, pausieren, abbrechen; Ergebnisse.',
        },
        automations: {
            name: 'Automatisierungen',
            desc: 'Automatisierungen erstellen, ein- und ausschalten.',
        },
        webhooks: {
            name: 'Webhooks',
            desc: 'Webhook-Endpunkte konfigurieren und testen.',
        },
        library: {
            name: 'Mediathek',
            desc: 'Dateien des Workspace sehen, umbenennen, verschieben und teilen; Ordner.',
        },
        insights: {
            name: 'Suche und Analysen',
            desc: 'Übersicht und Auswertungen, Ruhezeiten, Meta-Preise, Empfehlungen, der Stand von Datenanfragen und für Anbieter die Nutzung ihrer Kunden; Suche und Ihre Benachrichtigungen in den hier erlaubten Bereichen.',
        },
        market: {
            name: 'Market',
            desc: 'Erweiterungen im Market mit ihrem Status, ihre Verbindungen und was sie hinzugefügt haben; eine Erweiterung mit ihrem Market-Link empfehlen; die nicht sensiblen Einstellungen einer installierten Erweiterung ansehen und ändern (Installieren, Kaufen und Entfernen bleiben im Market).',
        },
        ai_profiles: {
            name: 'KI-Profile',
            desc: 'KI-Profile lesen und ändern; ein Gespräch an die KI übergeben oder zurücknehmen.',
        },
        support: {
            name: 'Support',
            desc: 'Die Support-Tickets Ihres Workspace bei Messora: lesen, eröffnen und beantworten.',
        },
        departments: {
            name: 'Abteilungen',
            desc: 'Abteilungen, Mitglieder und Routing; Gespräche übergeben oder übernehmen und den eigenen Status setzen (Klassifizierer und firmenweite Einstellungen bleiben im Panel).',
        },
        tickets: {
            name: 'Tickets',
            desc: 'Tickets lesen, eröffnen und ändern, ihrem Kontakt schreiben und Notizen hinzufügen.',
        },
        knowledge: {
            name: 'Wissensdatenbank',
            desc: 'Die Quellen, Seiten und Antworten, aus denen Ihre KI antwortet: lesen, hinzufügen und ändern.',
        },
        iys: {
            name: 'İYS',
            desc: 'Ob İYS für Sie gilt, zu meldende Abmeldungen und was Vorlagen fehlt; Zugangsdaten werden nie angezeigt.',
        },
        stores: {
            name: 'Shops',
            desc: 'Ihre verbundenen Onlineshops und die Bestellungen des Kunden einer Unterhaltung.',
        },
        workspace: {
            name: 'Arbeitsbereich und Team',
            desc: 'Einstellungen, Mitglieder und Rollen, KI-Nutzung und fehlgeschlagene Aufgaben. Nur lesen, ohne E-Mail-Adressen.',
        },
    },
    title: 'KI-Apps',
    heroTitle: 'Mit Messora aus Ihrer KI-App arbeiten',
    heroBody:
        'Fragen Sie Claude, ChatGPT oder Cursor, wer auf eine Antwort wartet, oder lassen Sie eine Kampagne vorbereiten. Sie arbeiten in diesem Workspace in Ihrem Namen, mit den Rechten Ihrer Rolle.',
    connect: 'Eine App verbinden',
    connectHint: 'Das machen Sie einmal pro App, am besten am Computer.',
    other: 'Eine andere App',
    otherNote: 'Jede App, die einen Remote-MCP-Server annimmt',
    claudeCodeNote: 'Im Terminal',
    setupTitle: '{app} verbinden',
    step: {
        copy: 'Kopieren Sie Ihre Messora-Adresse',
        run: 'Führen Sie das im Terminal aus',
        add: 'Fügen Sie sie in {app} hinzu',
        addOther: 'Fügen Sie sie in der App hinzu',
        allow: 'Erlauben Sie es in Messora',
        allowBody:
            'Die App öffnet Messora im Browser. Melden Sie sich an, prüfen Sie, was sie darf, und wählen Sie „Zugriff erlauben“.',
        done: 'Danach erscheint sie hier, und Sie können sie jederzeit trennen.',
    },
    how: {
        other: 'Suchen Sie in den Einstellungen nach „Remote-MCP-Server“ oder „Custom Connector“ und fügen Sie die Adresse ein. Fragt sie nach der Authentifizierung, wählen Sie OAuth.',
        claude: 'Settings → Connectors → Add custom connector, Adresse einfügen.',
        chatgpt:
            'Settings → Apps & Connectors → Create (Entwicklermodus), Adresse einfügen, Authentifizierung OAuth.',
        cursor: 'Settings → Tools & MCP → New MCP server, Adresse als url eintragen.',
        vscode: 'Command Palette → „MCP: Add Server“ → HTTP, Adresse einfügen.',
    },
    copy: 'Kopieren',
    copied: 'Kopiert',
    send: 'An meinen Computer senden',
    connected: 'Verbundene Apps',
    none: 'Noch keine App verbunden.',
    mine: 'Meine Apps',
    everyone: 'Alle Mitglieder',
    lastUsed: 'Zuletzt genutzt {when}',
    neverUsed: 'Noch nicht genutzt',
    ended: 'Getrennt',
    unverified: 'Nicht verifiziert',
    unverifiedBody:
        'Messora erkennt diese App nicht. Trennen Sie sie, wenn Sie sie nicht selbst verbunden haben.',
    may: 'Sie darf nutzen',
    facts: {
        member: 'Mitglied',
        since: 'Verbunden',
        used: 'Zuletzt genutzt',
        calls: 'Anfragen bisher',
        host: 'Adresse',
    },
    disconnect: 'Trennen',
    confirmTitle: '{app} trennen?',
    confirmBody:
        'Die App verliert sofort den Zugriff. Sie kann sich erst wieder verbinden, wenn jemand es erneut erlaubt.',
    disconnected: 'App getrennt.',
    can: 'Was Apps tun können',
    canHint:
        'Beim Verbinden wählen Sie, was davon eine App bekommt. Löschen, Mitglieder und Rollen, Zahlungen, Sicherheitseinstellungen und Datenexporte sind für Apps nie offen.',
    readOnly: 'Nur Lesen',
    notInPlan: 'Nicht in Ihrem Tarif',
    notForRole: 'Nichts für Ihre Rolle',
    keptTitle: 'Ihr Tarif enthält das nicht mehr',
    keptBody:
        'Die Apps unten können derzeit nicht arbeiten. Sie können sie weiterhin trennen.',
};

export default aiApps;
