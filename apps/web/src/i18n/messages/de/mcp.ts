import type { Messages } from '../en';

/** The MCP server: consent screen, connected apps, admin list. */
const mcp: Messages['mcp'] = {
    categories: {
        contacts: {
            name: 'Kontakte',
            desc: 'Kontakte suchen, erstellen und aktualisieren; Tags, Gruppen, Notizen.',
        },
        inbox: {
            name: 'Posteingang',
            desc: 'Unterhaltungen lesen, antworten, zuweisen, schließen, interne Notizen.',
        },
        messaging: {
            name: 'Nachrichten',
            desc: 'WhatsApp-Nachrichten und genehmigte Vorlagen senden.',
        },
        templates: {
            name: 'Vorlagen und Angebote',
            desc: 'Vorlagen auflisten, Vorlagenentwürfe und Angebote erstellen.',
        },
        campaigns: {
            name: 'Kampagnen',
            desc: 'Kampagnenentwürfe, Vorabprüfung, Planung, Ergebnisse.',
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
            desc: 'Die Dateien des Workspace auflisten.',
        },
        insights: {
            name: 'Suche und Analysen',
            desc: 'Den Workspace durchsuchen, Übersicht und Auswertungen.',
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
    via: 'über {client} (MCP)',
};

export default mcp;
