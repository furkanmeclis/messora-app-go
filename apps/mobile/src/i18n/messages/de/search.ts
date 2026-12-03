import type { Messages } from '../en';

const search: Messages['search'] = {
    title: 'Suche',
    label: 'Workspace durchsuchen',
    placeholder: 'Personen, Unterhaltungen, Nachrichten…',
    clear: 'Suche leeren',
    hintTitle: 'Alles finden',
    hintBody:
        'Durchsuchen Sie Kontakte, Unterhaltungen, Nachrichten, Vorlagen, Angebote und mehr.',
    minChars: 'Geben Sie mindestens {count} Zeichen ein.',
    searching: 'Suche läuft…',
    recent: 'Letzte Suchen',
    clearRecent: 'Leeren',
    removeRecent: '{query} aus den letzten Suchen entfernen',
    noResults: 'Keine Ergebnisse für „{query}“',
    noResultsBody:
        'Prüfen Sie die Schreibweise oder verwenden Sie weniger Wörter.',
    offlineTitle: 'Die Suche braucht eine Verbindung',
    offlineBody: 'Sie sind offline. Letzte Suchen bleiben für später erhalten.',
    quickActions: 'Schnellaktionen',
    locked: 'Nicht im Tarif Ihres Workspace enthalten',
    results: '{count} Ergebnis|{count} Ergebnisse',
    showing: '{shown} von {total}',
    openWeb: 'Öffnet sich im Web-Panel',
    actions: {
        message: 'Nachricht',
        profile: 'Profil',
        web: 'Im Web-Panel öffnen',
    },
    groups: {
        contacts: 'Kontakte',
        conversations: 'Unterhaltungen',
        messages: 'Nachrichten',
        campaigns: 'Kampagnen',
        templates: 'Vorlagen',
        automations: 'Automatisierungen',
        offers: 'Angebote',
        ai_profiles: 'KI-Agenten',
        webhooks: 'Webhooks',
        users: 'Team',
        library: 'Medienbibliothek',
    },
};
export default search;
