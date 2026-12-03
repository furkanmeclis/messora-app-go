import type { Messages } from '../en';

const assistant: Messages['assistant'] = {
    title: 'KI-Assistent',
    subtitle:
        'Fragen Sie zu Ihrem Workspace. Er arbeitet mit den Rechten Ihrer Rolle; Änderungen laufen erst nach Ihrer Freigabe.',
    newChat: 'Neuer Chat',
    threads: 'Chats',
    noThreads: 'Noch keine Chats.',
    noThreadsBody: 'Stellen Sie Ihre erste Frage, um einen zu beginnen.',
    untitled: 'Neuer Chat',
    rename: 'Umbenennen',
    renameTitle: 'Chat umbenennen',
    renameLabel: 'Titel',
    renamed: 'Chat umbenannt.',
    remove: 'Löschen',
    removeTitle: 'Diesen Chat löschen?',
    removeBody:
        'Der Chat und seine Nachrichten werden gelöscht. Das kann nicht rückgängig gemacht werden.',
    removed: 'Chat gelöscht.',
    chatActions: 'Chat-Aktionen',
    placeholder: 'Fragen zu Kontakten, Unterhaltungen, Vorlagen…',
    send: 'Senden',
    stop: 'Stopp',
    disclaimer:
        'Der Assistent kann Fehler machen; prüfen Sie wichtige Antworten. Jede Änderung wartet auf Ihre Freigabe.',
    thinking: 'Denkt nach…',
    welcome: {
        title: 'Hallo {name}, wie kann ich helfen?',
        body: 'Ich kann Dinge in Ihrem Workspace nachschlagen und Änderungen zur Freigabe vorbereiten.',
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
            title: 'Freigegebene Vorlagen',
            prompt: 'Welche Nachrichtenvorlagen sind genehmigt und versandbereit?',
        },
        campaigns: {
            title: 'Kampagnenergebnisse',
            prompt: 'Wie haben die letzten Kampagnen abgeschnitten? Vergleiche ihre Ergebnisse.',
        },
    },
    tool: {
        running: 'Läuft',
        done: 'Fertig',
        error: 'Fehlgeschlagen',
        pending: 'Wartet auf Ihre Freigabe',
        denied: 'Abgelehnt',
        cancelled: 'Nicht ausgeführt',
        items: '{count} Eintrag|{count} Einträge',
        write: 'Ändert Daten',
    },
    approval: {
        title: 'Diese Aktion freigeben?',
        body: 'Der Assistent möchte „{tool}“ in Ihrem Namen ausführen. Das wird im Audit-Log erfasst.',
        approve: 'Freigeben und ausführen',
        deny: 'Ablehnen',
    },
    status: {
        cancelled: 'Gestoppt.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED: 'Die KI-Credits des Workspace sind aufgebraucht.',
        AI_BUDGET_EXCEEDED:
            'Das monatliche KI-Budget des Workspace ist aufgebraucht.',
        AI_BUSY:
            'Der KI-Anbieter ist ausgelastet. Versuchen Sie es gleich erneut.',
        AI_REFUSED: 'Das Modell hat die Antwort abgelehnt.',
        AI_DISABLED: 'Die KI ist für den Workspace deaktiviert.',
        ASSISTANT_BUSY: 'Der Assistent antwortet in diesem Chat noch.',
        ASSISTANT_RATE_LIMITED:
            'Zu viele Fragen in einer Minute. Warten Sie kurz.',
        ASSISTANT_NOT_CONFIGURED: 'Der Assistent hat noch kein KI-Modell.',
        network: 'Die Verbindung wurde unterbrochen. Versuchen Sie es erneut.',
        generic:
            'Der Assistent konnte nicht antworten. Versuchen Sie es erneut.',
    },
    unavailable: {
        ai_disabled: {
            title: 'Die KI ist deaktiviert',
            body: 'Ein Admin kann die KI in den KI-Einstellungen des Workspace aktivieren.',
        },
        budget_exceeded: {
            title: 'Das monatliche KI-Budget ist aufgebraucht',
            body: 'Ein Admin kann das Budget in den KI-Einstellungen erhöhen, oder Sie warten auf den nächsten Monat.',
        },
        credits_exhausted: {
            title: 'Die KI-Credits sind aufgebraucht',
            body: 'Der Assistent pausiert, bis die Credits erneuert werden.',
        },
        not_configured: {
            title: 'Der Assistent ist noch nicht eingerichtet',
            body: 'Messora hat das KI-Modell des Assistenten noch nicht gewählt. Versuchen Sie es später erneut.',
        },
        support_session: {
            title: 'Nicht in Support-Sitzungen',
            body: 'Der Assistent funktioniert nur in den eigenen Sitzungen der Mitglieder.',
        },
        not_in_plan: {
            title: 'Nicht in Ihrem Tarif',
            body: 'Der Tarif des Workspace enthält den KI-Assistenten nicht.',
        },
    },
    copy: 'Kopieren',
    copied: 'Kopiert.',
};
export default assistant;
