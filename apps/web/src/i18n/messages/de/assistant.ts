import type { Messages } from '../en';

/** The in-panel AI assistant. */
const assistant: Messages['assistant'] = {
    title: 'KI-Assistent',
    subtitle:
        'Fragen Sie zu Ihrem Workspace. Er arbeitet mit den Berechtigungen Ihrer Rolle; Änderungen werden erst ausgeführt, wenn Sie sie genehmigen.',
    open: 'Assistent fragen',
    openShort: 'Assistent',
    fullPage: 'Als Seite öffnen',
    close: 'Schließen',
    newChat: 'Neuer Chat',
    threads: 'Chats',
    noThreads: 'Noch keine Chats.',
    untitled: 'Neuer Chat',
    rename: 'Umbenennen',
    renameTitle: 'Chat umbenennen',
    renameLabel: 'Titel',
    renamed: 'Chat umbenannt.',
    remove: 'Löschen',
    removeTitle: 'Diesen Chat löschen?',
    removeBody:
        'Der Chat und seine Nachrichten werden gelöscht. Dies kann nicht rückgängig gemacht werden.',
    removed: 'Chat gelöscht.',
    placeholder: 'Fragen zu Kontakten, Unterhaltungen, Vorlagen…',
    send: 'Senden',
    stop: 'Stoppen',
    disclaimer:
        'Der Assistent kann Fehler machen; prüfen Sie wichtige Antworten. Jede Änderung wartet auf Ihre Genehmigung.',
    thinking: 'Denkt nach…',
    welcome: {
        title: 'Hallo {name}, wie kann ich helfen?',
        body: 'Ich kann Dinge in Ihrem Workspace nachschlagen und Änderungen vorbereiten, die Sie genehmigen.',
        short: 'Fragen Sie, ich sehe nach. Änderungen laufen nach Ihrer Freigabe.',
    },
    suggestions: {
        unread: {
            title: 'Wartende Unterhaltungen',
            prompt: 'Welche Unterhaltungen warten auf eine Antwort? Fasse sie kurz zusammen.',
        },
        contacts: {
            title: 'Neue Kontakte',
            prompt: 'Welche Kontakte wurden kürzlich hinzugefügt? Liste sie in einer Tabelle auf.',
        },
        templates: {
            title: 'Genehmigte Vorlagen',
            prompt: 'Welche Vorlagen sind genehmigt und versandbereit?',
        },
        campaigns: {
            title: 'Kampagnenergebnisse',
            prompt: 'Wie haben die letzten Kampagnen abgeschnitten? Vergleiche ihre Ergebnisse.',
        },
        extensions: {
            title: 'Erweiterungen',
            prompt: 'Welche Erweiterungen gibt es?',
        },
        installedExtensions: {
            title: 'Installierte Erweiterungen',
            prompt: 'Welche Erweiterungen sind installiert, und funktionieren ihre Verbindungen?',
        },
        aiProfiles: {
            title: 'KI-Profile',
            prompt: 'Welche KI-Profile haben wir, und auf welche Nummern antworten sie?',
        },
        aiProfileHandoff: {
            title: 'Übergabe an das Team',
            prompt: 'Wann übergibt die KI ein Gespräch an das Team?',
        },
        supportTickets: {
            title: 'Support-Tickets',
            prompt: 'Welche unserer Support-Tickets sind offen? Fasse sie zusammen.',
        },
        supportWaiting: {
            title: 'Antworten vom Support',
            prompt: 'Hat das Support-Team von Messora auf eines unserer Tickets geantwortet?',
        },
    },
    tool: {
        running: 'Läuft',
        done: 'Fertig',
        error: 'Fehlgeschlagen',
        pending: 'Wartet auf Ihre Genehmigung',
        denied: 'Abgelehnt',
        cancelled: 'Nicht ausgeführt',
        items: '{count} Eintrag|{count} Einträge',
        write: 'Ändert Daten',
        details: 'Details',
        args: 'Argumente',
        result: 'Ergebnis',
    },
    approval: {
        title: 'Diese Aktion genehmigen?',
        body: 'Der Assistent möchte „{tool}“ in Ihrem Namen ausführen. Dies wird im Audit-Log festgehalten.',
        approve: 'Genehmigen und ausführen',
        deny: 'Ablehnen',
        privacy: 'Datenschutzerklärung von „{name}“ (Version {version})',
        privacyAccept:
            'Mit der Bestätigung wird die Erweiterung installiert und die vollständige Erklärung für den Workspace akzeptiert.',
        privacyFull: 'Vollständige Erklärung lesen',
    },
    status: {
        cancelled: 'Gestoppt.',
        maxSteps: 'Nach Erreichen des Schrittlimits gestoppt.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED: 'Die KI-Credits des Workspace sind aufgebraucht.',
        AI_BUDGET_EXCEEDED:
            'Das monatliche KI-Budget des Workspace ist aufgebraucht.',
        AI_BUSY:
            'Der KI-Anbieter ist ausgelastet. Versuchen Sie es gleich noch einmal.',
        AI_REFUSED: 'Das Modell hat die Antwort verweigert.',
        AI_DISABLED: 'KI ist für den Workspace ausgeschaltet.',
        ASSISTANT_BUSY: 'Der Assistent antwortet in diesem Chat noch.',
        ASSISTANT_RATE_LIMITED:
            'Zu viele Fragen in einer Minute. Bitte warten Sie einen Moment.',
        ASSISTANT_NOT_CONFIGURED: 'Der Assistent hat noch kein KI-Modell.',
        network: 'Die Verbindung wurde unterbrochen. Versuchen Sie es erneut.',
        gone: 'Diesen Chat gibt es nicht mehr.',
        generic:
            'Der Assistent konnte nicht antworten. Versuchen Sie es erneut.',
    },
    unavailable: {
        ai_disabled: {
            title: 'KI ist ausgeschaltet',
            body: 'Schalten Sie KI in den KI-Einstellungen des Workspace ein, um den Assistenten zu nutzen.',
            action: 'KI-Einstellungen',
        },
        budget_exceeded: {
            title: 'Das monatliche KI-Budget ist aufgebraucht',
            body: 'Erhöhen Sie das Budget in den KI-Einstellungen oder warten Sie auf den nächsten Monat.',
            action: 'KI-Einstellungen',
        },
        credits_exhausted: {
            title: 'Die KI-Credits sind aufgebraucht',
            body: 'Der Assistent pausiert, bis die Credits erneuert oder weitere hinzugefügt werden.',
            action: 'Tarif und Credits',
        },
        not_configured: {
            title: 'Der Assistent ist noch nicht eingerichtet',
            body: 'Messora hat das KI-Modell des Assistenten noch nicht festgelegt. Versuchen Sie es später erneut.',
            action: '',
        },
        support_session: {
            title: 'Nicht in Support-Sitzungen',
            body: 'Der Assistent funktioniert nur in den eigenen Sitzungen der Mitglieder.',
            action: '',
        },
        not_in_plan: {
            title: 'Nicht in Ihrem Tarif',
            body: 'Der KI-Assistent ist in den Tarifen Growth, Pro und Enterprise enthalten.',
            action: 'Tarife ansehen',
        },
    },
    usage: '{credits} Credits',
    via: 'über den KI-Assistenten',
    copy: 'Kopieren',
    copied: 'Kopiert.',
    tools: '{count} Tool verfügbar|{count} Tools verfügbar',
    admin: {
        title: 'Nutzung des Assistenten',
        description:
            'Wie stark jeder Workspace den KI-Assistenten im Panel nutzt: Antworten, Tool-Aufrufe, Tokens und die dafür verbrauchten KI-Credits (kein Nachrichtentext).',
        days: 'Letzte {count} Tage',
        search: 'Workspaces suchen',
        empty: 'Kein Workspace hat den Assistenten in diesem Zeitraum genutzt.',
        cols: {
            tenant: 'Workspace',
            tenants: 'Workspaces',
            members: 'Mitglieder',
            turns: 'Antworten',
            toolCalls: 'Tool-Aufrufe',
            tokens: 'Tokens (ein / aus)',
            credits: 'Credits',
            cost: 'Kosten (USD)',
            errors: 'Fehler',
            lastUsed: 'Zuletzt genutzt',
        },
        modelTitle: 'Modell des KI-Assistenten',
        modelHint:
            'Der Schlüssel und das Modell, mit denen der Assistent im Panel antwortet. Ohne Auswahl verwendet er das obige Standardmodell. Aufrufe werden mit den KI-Credits des Workspace bezahlt.',
        model: 'Modell',
        useDefault: 'Standardmodell',
        toolsHint:
            'Wählen Sie ein Modell, das Tools zuverlässig aufruft (z. B. Claude Sonnet, GPT-5): Der Assistent arbeitet über die MCP-Tools.',
    },
};

export default assistant;
