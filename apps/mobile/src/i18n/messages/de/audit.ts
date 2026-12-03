import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Audit-Log',
    description:
        'Alle sicherheitsrelevanten Aktionen, neueste zuerst. Einträge können nicht geändert oder gelöscht werden.',
    actionFilter: 'Aktion',
    actionPlaceholder: 'z. B. user.login oder campaign.',
    everyone: 'Alle',
    filteredBy: 'Nur {action}',
    clearFilter: 'Filter entfernen',
    filterBy: 'Nur diese Aktion anzeigen',
    filterActor: 'Nur diese Person anzeigen',
    empty: 'Keine Einträge.',
    system: 'System',
    unknown: 'Unbekannt',
    apiKey: 'API-Schlüssel',
    assistant: 'KI-Assistent',
    when: 'Wann',
    who: 'Wer',
    action: 'Aktion',
    entity: 'Element',
    ip: 'IP-Adresse',
    request: 'Anfrage',
    changes: 'Änderungen',
    noChanges: 'Keine Details erfasst.',
};
export default audit;
