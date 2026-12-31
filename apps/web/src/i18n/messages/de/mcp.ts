import type { Messages } from '../en';

/** The MCP server: consent screen, connected apps, admin list. */
const mcp: Messages['mcp'] = {
    categories: {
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
            desc: 'Abteilungen, Mitglieder und Routing; Gespräche übergeben oder übernehmen und den eigenen Status setzen (eigenes Routing-System und firmenweite Einstellungen bleiben im Panel).',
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
    consent: {
        metaTitle: 'App verbinden',
        title: '{client} möchte in Ihrem Messora-Workspace arbeiten',
        subtitle:
            'Die App handelt in Ihrem Namen, mit genau den Berechtigungen Ihrer Rolle, bis Sie die Verbindung trennen.',
        verified: 'Bekannte App',
        unverified: 'Nicht verifizierte App',
        unverifiedBody:
            'Messora kennt diese App nicht. Fahren Sie nur fort, wenn Sie diese Verbindung selbst gestartet haben und der App vertrauen.',
        claims: 'Diese App nennt sich {brand}, aber ihre Codes gehen an {host}, nicht an {brand}. Fahren Sie nur fort, wenn Sie sicher sind.',
        claimsMetadata:
            'Diese App nennt sich {brand}, aber ihre Angaben stammen von {host} und ihre Codes gehen an {redirect}, nicht an {brand}. Fahren Sie nur fort, wenn Sie sicher sind.',
        metadataHost: 'App-Angaben von',
        workspace: 'Workspace',
        signedInAs: 'Angemeldet als {name} · {email}',
        switch: 'Anderen Workspace verwenden',
        accessTitle: 'Die App kann',
        accessHint:
            'Nur im Rahmen Ihrer Rolle. Das Löschen des Workspace, Mitglieder und Rollen, Abrechnung, API-Schlüssel, Sicherheitseinstellungen und Datenexporte sind für Apps nie verfügbar.',
        tools: '{count} Tool|{count} Tools',
        readOnly: 'Nur lesen',
        notInPlan: 'Nicht in Ihrem Tarif',
        noneForRole: 'Nichts für Ihre Rolle',
        redirect: 'Anschließend kehren Sie zu {host} zurück.',
        existing:
            'Sie haben diese App bereits verbunden: Eine erneute Freigabe aktualisiert ihren Zugriff.',
        approve: 'Zugriff erlauben',
        deny: 'Abbrechen',
        approving: 'Wird verbunden…',
        planTitle: 'Ihr Tarif enthält den MCP-Server nicht',
        planBody:
            'Upgraden Sie den Tarif des Workspace, um KI-Apps wie Claude, ChatGPT oder Cursor zu verbinden.',
        errorTitle: 'Diese Verbindung kann nicht fortgesetzt werden',
        back: 'Zurück zur App',
        toPanel: 'Zu Messora',
        support:
            'Support-Sitzungen können keine Apps verbinden. Melden Sie sich mit Ihrem eigenen Konto an, um fortzufahren.',
    },
    page: {
        endpointTitle: 'MCP-Adresse',
        endpointHint:
            'Fügen Sie diese Adresse in Ihrer KI-App als Remote-MCP-Server (benutzerdefinierter Connector) hinzu. Die App öffnet dann Messora, damit Sie den Zugriff erlauben können.',
        copy: 'Kopieren',
        copied: 'Adresse kopiert',
        howTitle: 'So verbinden Sie',
        how: {
            claude: 'Settings → Connectors → Add custom connector, Adresse einfügen.',
            chatgpt:
                'Settings → Apps & Connectors → Create (Entwicklermodus), Adresse einfügen, Authentifizierung OAuth.',
            cursor: 'Settings → Tools & MCP → New MCP server, Adresse als url eintragen.',
            vscode: 'Command Palette → „MCP: Add Server“ → HTTP, Adresse einfügen.',
        },
        packsTitle: 'Tool-Pakete',
        packsHint:
            'Mit allen Paketen stehen Ihnen {count} Tools zur Verfügung.',
        locked: 'Nicht im Tarif',
        notInstalled: 'Nicht installiert',
        paused: 'Pausiert',
        requiresInactive: 'Benötigt eine andere Erweiterung',
        mine: 'Meine Apps',
        workspace: 'Alle Mitglieder',
        listTitle: 'Verbundene Apps',
        columns: {
            app: 'App',
            member: 'Mitglied',
            access: 'Zugriff',
            lastUsed: 'Zuletzt verwendet',
            calls: 'Aufrufe',
            connected: 'Verbunden',
            status: 'Status',
        },
        active: 'Verbunden',
        revoked: 'Getrennt',
        never: 'Nie',
        disconnect: 'Trennen',
        confirmTitle: '{client} trennen?',
        confirmBody:
            'Die App verliert sofort den Zugriff. Sie kann sich erst wieder verbinden, wenn jemand sie erneut erlaubt.',
        disconnected: 'App getrennt',
        emptyTitle: 'Noch keine verbundenen Apps',
        emptyBody:
            'Fügen Sie die MCP-Adresse in Claude, ChatGPT, Cursor oder einer anderen KI-App hinzu, um von dort mit Messora zu arbeiten.',
        unverified: 'Nicht verifiziert',
        all: 'Alle Pakete',
    },
    admin: {
        title: 'MCP-Verbindungen',
        description:
            'Über den MCP-Server mit Workspaces verbundene KI-Apps; trennen Sie jede davon bei Bedarf.',
        search: 'App, E-Mail des Mitglieds oder Unternehmen',
        active: 'Aktive Verbindungen',
        tenants: 'Unternehmen',
        calls: 'Tool-Aufrufe',
        status: { all: 'Alle', active: 'Verbunden', revoked: 'Getrennt' },
        columns: {
            company: 'Unternehmen',
            app: 'App',
            member: 'Mitglied',
            access: 'Zugriff',
            lastUsed: 'Zuletzt verwendet',
            calls: 'Aufrufe',
            connected: 'Verbunden',
            status: 'Status',
        },
        revoke: 'Trennen',
        confirmTitle: 'Diese App trennen?',
        confirmBody:
            'Alle Tokens der Verbindung enden sofort; das Audit-Log des Workspace protokolliert dies.',
        revoked: 'Getrennt',
        empty: 'Keine Verbindungen',
    },
    gate: {
        title: 'Admin-MCP',
        description:
            'Verbinden Sie eine KI-App wie Claude mit dem Admin-Bereich: Sie sichtet Fehler, bearbeitet Support-Anfragen und liest die Kennzahlen, in Ihrem Namen.',
        endpointTitle: 'Admin-MCP-Adresse',
        endpointHint:
            'Fügen Sie diese Adresse in Ihrer KI-App als entfernten MCP-Server (benutzerdefinierter Connector) hinzu. Die App öffnet diesen Bereich zur Freigabe; Zwei-Faktor-Anmeldung ist Pflicht.',
        warning:
            'Antworten auf Anfragen, die die App schreibt, gehen sofort per E-Mail an Kunden. Jeder Tool-Aufruf, auch Lesezugriffe, wird im Audit-Log festgehalten.',
        toolsTitle: 'Tools',
        groups: {
            errors: 'Fehler',
            mobile: 'Mobile App',
            support: 'Support',
            companies: 'Firmen und Nutzer',
            system: 'System',
            google: 'Google und Akquise',
        },
        readOnly: 'Nur lesen',
        writes: 'Ändert Daten',
        connectionsTitle: 'Verbindungen',
        columns: {
            app: 'App',
            admin: 'Admin',
            calls: 'Aufrufe',
            lastUsed: 'Zuletzt genutzt',
            connected: 'Verbunden',
            status: 'Status',
        },
        mine: 'Sie',
        status: { active: 'Verbunden', revoked: 'Getrennt' },
        revoke: 'Trennen',
        confirmTitle: 'Diese App trennen?',
        confirmBody:
            'Alle Tokens der Verbindung enden sofort; die App muss neu freigegeben werden.',
        revoked: 'Verbindung beendet',
        empty: 'Noch keine App verbunden',
        consent: {
            metaTitle: 'App mit dem Admin-Bereich verbinden',
            title: '{client} möchte im Messora-Admin-Bereich arbeiten',
            subtitle:
                'Sie handelt in Ihrem Namen mit Plattform-Admin-Rechten, bis Sie sie trennen. Die Zwei-Faktor-Anmeldung bleibt Pflicht.',
            accessTitle: 'Sie kann',
            accessHint:
                'Abrechnung, Zahlungen, Tarife, Admin-Konten und Einstellungen sind für Apps nie zugänglich.',
            reply: 'Support-Antworten, die sie schreibt, gehen sofort an Kunden.',
        },
    },
    via: 'über {client} (MCP)',
};

export default mcp;
